package com.bookit.backend.payment;

import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

@Component
class RazorpayGateway {
    final String mode;
    final String key;
    private final String secret;
    private final String webhookSecret;
    private final RestClient api;

    RazorpayGateway(@Value("${app.payments.mode:disabled}") String mode,
                    @Value("${RAZORPAY_KEY_ID:}") String key,
                    @Value("${RAZORPAY_KEY_SECRET:}") String secret,
                    @Value("${RAZORPAY_WEBHOOK_SECRET:}") String webhookSecret) {
        this.mode = mode;
        this.key = key;
        this.secret = secret;
        this.webhookSecret = webhookSecret;
        if ("razorpay".equals(mode) && (!key.startsWith("rzp_test_") || secret.isBlank() || webhookSecret.isBlank())) {
            throw new IllegalArgumentException("Razorpay test credentials and webhook secret required");
        }
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(3)).build());
        factory.setReadTimeout(Duration.ofSeconds(6));
        api = RestClient.builder().baseUrl("https://api.razorpay.com/v1")
                .requestFactory(factory).defaultHeaders(h -> h.setBasicAuth(key, secret)).build();
    }

    String order(Payment p) {
        if ("demo".equals(mode)) return "demo_" + p.holdId;
        requireTest();
        try {
            var order = api.post().uri("/orders").body(Map.of("amount", p.total, "currency", "INR",
                    "receipt", p.holdId)).retrieve().body(JsonNode.class);
            if (order != null && order.path("id").asString("").startsWith("order_")
                    && order.path("amount").asLong() == p.total && "INR".equals(order.path("currency").asString())) {
                return order.get("id").asString();
            }
        } catch (RestClientException ex) {
            throw unavailable();
        }
        throw unavailable();
    }

    JsonNode payments(String orderId) {
        requireTest();
        try {
            var result = api.get().uri("/orders/{id}/payments", orderId).retrieve().body(JsonNode.class);
            if (result != null && result.path("items").isArray()) return result.get("items");
        } catch (RestClientException ex) {
            throw unavailable();
        }
        throw unavailable();
    }

    void verifyCallback(String orderId, String paymentId, String signature) {
        requireTest();
        verify(secret, (orderId + "|" + paymentId).getBytes(StandardCharsets.UTF_8), signature);
    }

    void verifyWebhook(byte[] raw, String signature) {
        requireTest();
        verify(webhookSecret, raw, signature);
    }

    private void requireTest() {
        if (!"razorpay".equals(mode)) throw unavailable();
    }

    private ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Payment service unavailable");
    }

    private static void verify(String secret, byte[] body, String signature) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            if (signature != null && signature.matches("[0-9a-fA-F]{64}")
                    && MessageDigest.isEqual(mac.doFinal(body), HexFormat.of().parseHex(signature))) return;
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException(ex);
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid payment signature");
    }
}
