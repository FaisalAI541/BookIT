package com.bookit.backend.payment;

import com.bookit.backend.model.User;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api/payments")
class CheckoutController {
    private final CheckoutService service;
    private final RazorpayGateway gateway;
    private final ObjectMapper mapper;

    CheckoutController(CheckoutService service, RazorpayGateway gateway, ObjectMapper mapper) {
        this.service = service;
        this.gateway = gateway;
        this.mapper = mapper;
    }

    @GetMapping
    List<CheckoutService.Summary> history(@AuthenticationPrincipal User user) {
        return service.history(user);
    }

    @PostMapping("/{id}/quote")
    CheckoutService.Summary quote(@PathVariable String id, @RequestParam(required = false) String coupon,
                                  @AuthenticationPrincipal User user) {
        return service.quote(id, coupon, user);
    }

    @PostMapping("/{id}/order")
    CheckoutService.Summary order(@PathVariable String id, @RequestParam long total, @AuthenticationPrincipal User user) {
        return service.start(id, total, user);
    }

    @PostMapping("/{id}/simulate")
    CheckoutService.Summary simulate(@PathVariable String id, @RequestParam boolean success, @AuthenticationPrincipal User user) {
        return service.simulate(id, success, user);
    }

    record Callback(String paymentId, String signature) {}

    @PostMapping("/{id}/verify")
    CheckoutService.Summary verify(@PathVariable String id, @RequestBody Callback body, @AuthenticationPrincipal User user) {
        if (body.paymentId() == null || body.paymentId().isBlank()) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST);
        }
        return service.check(id, user, body.paymentId(), body.signature());
    }

    @PostMapping("/{id}/reconcile")
    CheckoutService.Summary reconcile(@PathVariable String id, @AuthenticationPrincipal User user) {
        return service.check(id, user, null, null);
    }

    @PostMapping("/webhook")
    void webhook(@RequestBody byte[] body, @RequestHeader("X-Razorpay-Signature") String signature) {
        gateway.verifyWebhook(body, signature);
        var payload = mapper.readTree(body).path("payload");
        String orderId = payload.path("payment").path("entity").path("order_id").asString("");
        if (orderId.isBlank()) orderId = payload.path("order").path("entity").path("id").asString("");
        if (!orderId.isBlank()) {
            service.webhook(orderId);
        } else {
            String paymentId = payload.path("refund").path("entity").path("payment_id").asString("");
            if (!paymentId.isBlank()) service.refundWebhook(paymentId);
        }
    }
}
