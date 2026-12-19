package com.bookit.backend.config;

import com.bookit.backend.cache.EventCache;
import com.bookit.backend.model.Event;
import com.bookit.backend.repository.EventRepository;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.seed.enabled", havingValue = "true", matchIfMissing = true)
public class DataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final EventRepository eventRepository;
    private final EventCache eventCache;

    public DataSeeder(EventRepository eventRepository, EventCache eventCache) {
        this.eventRepository = eventRepository;
        this.eventCache = eventCache;
    }

    @Override
    public void run(ApplicationArguments args) {
        LocalDateTime base = LocalDateTime.now()
                .plusDays(3)
                .withHour(19)
                .withMinute(0)
                .withSecond(0)
                .withNano(0);

        List<SeedEvent> catalog = List.of(
                new SeedEvent(
                        "Arijit Singh Live in Concert",
                        "An unforgettable evening of soulful hits, live orchestral arrangements, and stadium sing-alongs under the stars.",
                        "Palace Grounds, Bengaluru",
                        base.plusDays(4),
                        500, 95, new BigDecimal("2499.00"), "CONCERT"
                ),
                new SeedEvent(
                        "Coldplay: Music of the Spheres",
                        "World tour stadium spectacle featuring LED wristbands, fireworks, and iconic anthems from across two decades.",
                        "DY Patil Stadium, Mumbai",
                        base.plusDays(11),
                        800, 120, new BigDecimal("4999.00"), "CONCERT"
                ),
                new SeedEvent(
                        "Prateek Kuhad — Silhouettes Tour",
                        "Intimate indie-pop night blending acoustic favorites and new arrangements from the Silhouettes album.",
                        "Jawaharlal Nehru Stadium, Delhi",
                        base.plusDays(15),
                        300, 210, new BigDecimal("1799.00"), "CONCERT"
                ),
                new SeedEvent(
                        "Zakir Khan — Papa Yaar Live",
                        "Brand-new stand-up special packed with storytelling, family nostalgia, and signature observational comedy.",
                        "Good Shepherd Auditorium, Bengaluru",
                        base.plusDays(2).withHour(20),
                        180, 32, new BigDecimal("999.00"), "COMEDY"
                ),
                new SeedEvent(
                        "Samay Raina Unfiltered",
                        "High-energy stand-up night with crowd work, rapid-fire punchlines, and surprise guest appearances.",
                        "Nehru Centre, Mumbai",
                        base.plusDays(6).withHour(20),
                        220, 145, new BigDecimal("1299.00"), "COMEDY"
                ),
                new SeedEvent(
                        "RCB vs CSK — T20 Derby",
                        "Electric floodlit rivalry clash with live DJ sets, fan zones, and unforgettable last-over drama.",
                        "M. Chinnaswamy Stadium, Bengaluru",
                        base.plusDays(9).withHour(19).withMinute(30),
                        600, 72, new BigDecimal("1999.00"), "SPORTS"
                ),
                new SeedEvent(
                        "Mumbai Indians vs KKR",
                        "Prime-time T20 showdown by the bay featuring top international stars and roaring stadium energy.",
                        "Wankhede Stadium, Mumbai",
                        base.plusDays(13).withHour(19).withMinute(30),
                        500, 310, new BigDecimal("1599.00"), "SPORTS"
                ),
                new SeedEvent(
                        "Mughal-e-Azam: The Musical",
                        "Broadway-style theatrical production bringing classic cinema to life with live singing and Kathak choreography.",
                        "NCPA Jamshed Bhabha Theatre, Mumbai",
                        base.plusDays(8).withHour(18).withMinute(30),
                        250, 118, new BigDecimal("1499.00"), "THEATRE"
                ),
                new SeedEvent(
                        "Hamilton — Touring Showcase",
                        "Acclaimed stage showcase blending hip-hop, R&B, and timeless Broadway storytelling.",
                        "Kamani Auditorium, Delhi",
                        base.plusDays(18).withHour(18).withMinute(30),
                        200, 40, new BigDecimal("2199.00"), "THEATRE"
                ),
                new SeedEvent(
                        "Spring Boot & Microservices Live",
                        "Hands-on backend engineering workshop covering PostgreSQL locking, Redis caching, and resilient API design.",
                        "Bengaluru Tech Hub, Bengaluru",
                        base.plusDays(5).withHour(10),
                        100, 68, new BigDecimal("499.00"), "TECH"
                ),
                new SeedEvent(
                        "Kafka & Distributed Systems Summit",
                        "Deep-dive talks on event-driven architectures, stream processing, observability, and high-throughput systems.",
                        "HICC Convention Centre, Hyderabad",
                        base.plusDays(16).withHour(9).withMinute(30),
                        250, 190, new BigDecimal("1499.00"), "TECH"
                ),
                new SeedEvent(
                        "AI Builders Night & Demo Day",
                        "Evening lightning talks, live product demos, and networking with founders, engineers, and designers.",
                        "T-Hub 2.0, Hyderabad",
                        base.plusDays(7).withHour(18),
                        150, 28, new BigDecimal("799.00"), "TECH"
                )
        );

        int inserted = 0;
        for (SeedEvent item : catalog) {
            if (!eventRepository.existsByTitle(item.title())) {
                Event event = new Event(
                        item.title(),
                        item.description(),
                        item.venue(),
                        item.eventDate(),
                        item.totalSeats(),
                        item.price(),
                        item.category()
                );
                event.setAvailableSeats(item.availableSeats());
                eventRepository.save(event);
                inserted++;
            }
        }

        if (inserted > 0) {
            eventCache.evictAll();
            log.info("Seeded {} sample BookIt events across concerts, comedy, sports, theatre, and tech", inserted);
        }
    }

    private record SeedEvent(
            String title,
            String description,
            String venue,
            LocalDateTime eventDate,
            int totalSeats,
            int availableSeats,
            BigDecimal price,
            String category
    ) {
    }
}
