package com.bookit.backend.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.bookit.backend.model.Role;
import com.bookit.backend.model.User;
import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.Test;

class JwtServiceTest {

    private static final String TEST_SECRET = "unit-test-secret-key-at-least-32-bytes-long!";

    @Test
    void rejectsShortSecret() {
        assertThatThrownBy(() -> new JwtService("too-short", 60_000))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("at least 32 bytes");
    }

    @Test
    void generatesAndValidatesTokenForMatchingUser() {
        JwtService jwtService = new JwtService(TEST_SECRET, 60_000);
        User user = new User("Alice", "alice@example.com", "hashed", Role.USER);

        String token = jwtService.generateToken(user);

        assertThat(jwtService.extractEmail(token)).isEqualTo("alice@example.com");
        assertThat(jwtService.isTokenValid(token, user)).isTrue();
    }

    @Test
    void rejectsTokenForDifferentUser() {
        JwtService jwtService = new JwtService(TEST_SECRET, 60_000);
        User alice = new User("Alice", "alice@example.com", "hashed", Role.USER);
        User bob = new User("Bob", "bob@example.com", "hashed", Role.USER);

        String token = jwtService.generateToken(alice);

        assertThat(jwtService.isTokenValid(token, bob)).isFalse();
    }

    @Test
    void rejectsExpiredToken() {
        JwtService jwtService = new JwtService(TEST_SECRET, -1_000);
        User user = new User("Alice", "alice@example.com", "hashed", Role.USER);

        String token = jwtService.generateToken(user);

        assertThatThrownBy(() -> jwtService.isTokenValid(token, user))
                .isInstanceOf(JwtException.class);
    }
}
