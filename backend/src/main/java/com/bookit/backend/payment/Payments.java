package com.bookit.backend.payment;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.*;

interface Payments extends JpaRepository<Payment, String> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Payment> findByHoldId(String holdId);
    Optional<Payment> findByOrderId(String orderId);
    Optional<Payment> findByPaymentId(String paymentId);
    List<Payment> findByOwnerIdOrderByCreatedAtDesc(Long ownerId);
}
