package com.bookit.backend.config;

import com.bookit.backend.cache.EventCache;
import com.bookit.backend.hold.SeatHoldStore;
import com.bookit.backend.repository.BookingRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.transaction.support.TransactionTemplate;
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

    private final BookingRepository bookings;
    private final SeatHoldStore holds;
    private final TransactionTemplate transactions;
    private final boolean expandSamples;

    public DataSeeder(EventRepository eventRepository, EventCache eventCache,
                      BookingRepository bookings, SeatHoldStore holds, TransactionTemplate transactions,
                      @Value("${app.seed.expand-samples:false}") boolean expandSamples) {
        this.bookings = bookings;
        this.holds = holds;
        this.transactions = transactions;
        this.expandSamples = expandSamples;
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
                // Concerts (5)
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
                        40000, 6000, new BigDecimal("4999.00"), "CONCERT"
                ),
                new SeedEvent(
                        "Prateek Kuhad — Silhouettes Tour",
                        "Intimate indie-pop night blending acoustic favorites and new arrangements from the Silhouettes album.",
                        "Jawaharlal Nehru Stadium, Delhi",
                        base.plusDays(15),
                        36000, 25200, new BigDecimal("1799.00"), "CONCERT"
                ),
                new SeedEvent(
                        "Diljit Dosanjh — Dil-Luminati",
                        "High-octane arena night featuring chart-topping Punjabi hits, live dhol ensembles, and dazzling visuals.",
                        "Indira Gandhi Arena, Delhi",
                        base.plusDays(21),
                        12000, 1520, new BigDecimal("3499.00"), "CONCERT"
                ),
                new SeedEvent(
                        "Anuv Jain — Acoustic Evenings",
                        "Stripped-back sunset concert celebrating indie songwriting and heartfelt crowd sing-alongs.",
                        "Shilpakala Vedika, Hyderabad",
                        base.plusDays(12).withHour(18).withMinute(30),
                        240, 165, new BigDecimal("1299.00"), "CONCERT"
                ),
                // Comedy (5)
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
                        "Abhishek Upmanyu — Toxic",
                        "Razor-sharp observational comedy taking on everyday chaos, office life, and modern relationships.",
                        "MLR Convention Centre, Bengaluru",
                        base.plusDays(14).withHour(19).withMinute(30),
                        200, 44, new BigDecimal("1199.00"), "COMEDY"
                ),
                new SeedEvent(
                        "Kenny Sebastian — Professor of Tomfoolery",
                        "Musical stand-up blending catchy guitar riffs, improv banter, and feel-good storytelling.",
                        "Kala Mandir, Hyderabad",
                        base.plusDays(19).withHour(20),
                        190, 130, new BigDecimal("899.00"), "COMEDY"
                ),
                new SeedEvent(
                        "Anubhav Singh Bassi — Kisi Ko Batana Mat",
                        "Classic hostel anecdotes and chaotic real-life stories told at breakneck comedic pace.",
                        "Talkatora Stadium, Delhi",
                        base.plusDays(23).withHour(19),
                        320, 62, new BigDecimal("1499.00"), "COMEDY"
                ),
                // Sports (4)
                new SeedEvent(
                        "RCB vs CSK — T20 Derby",
                        "Electric floodlit rivalry clash with live DJ sets, fan zones, and unforgettable last-over drama.",
                        "M. Chinnaswamy Stadium, Bengaluru",
                        base.plusDays(9).withHour(19).withMinute(30),
                        36000, 4320, new BigDecimal("1999.00"), "SPORTS"
                ),
                new SeedEvent(
                        "Mumbai Indians vs KKR",
                        "Prime-time T20 showdown by the bay featuring top international stars and roaring stadium energy.",
                        "Wankhede Stadium, Mumbai",
                        base.plusDays(13).withHour(19).withMinute(30),
                        32000, 19840, new BigDecimal("1599.00"), "SPORTS"
                ),
                new SeedEvent(
                        "Sunrisers vs Delhi Capitals",
                        "High-scoring evening clash under bright stadium lights with big sixes and electric crowd chants.",
                        "Rajiv Gandhi Stadium, Hyderabad",
                        base.plusDays(17).withHour(19).withMinute(30),
                        40000, 23120, new BigDecimal("1299.00"), "SPORTS"
                ),
                new SeedEvent(
                        "Pro Kabaddi — Bengaluru Bulls Home Leg",
                        "Fast-paced indoor arena thriller packed with super raids, tackles, and non-stop crowd energy.",
                        "Kanteerava Indoor Stadium, Bengaluru",
                        base.plusDays(20).withHour(20),
                        8000, 4800, new BigDecimal("699.00"), "SPORTS"
                ),
                // Theatre (4)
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
                        "The Phantom of the Opera — Gala",
                        "Grand orchestral stage gala featuring sweeping melodies, dramatic lighting, and opulent period costumes.",
                        "Chowdiah Memorial Hall, Bengaluru",
                        base.plusDays(22).withHour(19),
                        220, 140, new BigDecimal("1899.00"), "THEATRE"
                ),
                new SeedEvent(
                        "Mahabharata: An Epic Retelling",
                        "Contemporary ensemble theatre weaving timeless mythology with striking stagecraft and live percussion.",
                        "Prithvi Theatre, Mumbai",
                        base.plusDays(10).withHour(18),
                        160, 25, new BigDecimal("999.00"), "THEATRE"
                ),
                // Tech (4)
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
                ),
                new SeedEvent(
                        "Cloud Native & Kubernetes Con",
                        "Full-day engineering track covering production observability, scaling stateful workloads, and security.",
                        "Jio World Convention Centre, Mumbai",
                        base.plusDays(24).withHour(9).withMinute(30),
                        400, 275, new BigDecimal("1999.00"), "TECH"
                )
        );

        // Modeled demo allocations only. Normal startup never resizes existing records.
        if (expandSamples) {
            for (SeedEvent item : catalog) {
                if (item.totalSeats() < 8000) continue;
                for (Event sample : eventRepository.findAllByTitle(item.title())) {
                    Boolean expanded = transactions.execute(status -> {
                        Event current = eventRepository.findByIdForUpdate(sample.getId()).orElseThrow();
                        if (!isOriginalSample(current, item) || bookings.existsByEventId(current.getId())
                                || holds.getActiveHeldSeats(current.getId()) > 0) return false;
                        current.setTotalSeats(item.totalSeats());
                        current.setAvailableSeats(item.availableSeats());
                        return true;
                    });
                    if (Boolean.TRUE.equals(expanded)) {
                        eventCache.evictEvent(sample.getId());
                        log.info("Expanded sample event {} to {} tickets", sample.getId(), item.totalSeats());
                    }
                }
            }
        }

        int inserted = seedCinema(base);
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

    private int seedCinema(LocalDateTime base) {
        String title = "The Last Orbit";
        if (eventRepository.existsByTitle(title)) return 0;
        return transactions.execute(status -> {
            for (int day = 0; day < 3; day++) {
                LocalDateTime date = base.plusDays(day);
                screening(title, date.withHour(11), "Lumen Cinemas, Bengaluru", "English", "2D", "1", 220, 92);
                screening(title, date.withHour(15), "Lumen Cinemas, Bengaluru", "Hindi", "2D", "1", 260, 15);
                screening(title, date.withHour(19), "Lumen Cinemas, Bengaluru", "English", "IMAX", "2", 490, 54);
                screening(title, date.withHour(18), "Arcade Multiplex, Bengaluru", "English", "4DX", "3", 540, day == 0 ? 0 : 48);
                screening(title, date.withHour(20), "Arcade Multiplex, Bengaluru", "Hindi", "2D", "1", 290, 72);
                screening(title, date.withHour(21), "Lumen Cinemas, Mumbai", "Hindi", "2D", "2", 300, 81);
            }
            return 18;
        });
    }

    private void screening(String title, LocalDateTime time, String venue, String language,
                           String format, String screen, int price, int remaining) {
        Event event = new Event(title,
                "A radio engineer hears her sister’s voice from a spacecraft that vanished twelve years ago. She has one orbit to answer.",
                venue, time, 96, BigDecimal.valueOf(price), "MOVIE");
        event.setAvailableSeats(remaining);
        event.setScreening(new com.bookit.backend.model.Screening("last-orbit-demo", language,
                format, "Screen " + screen, "Mira Sen, Dev Arora, Tara Roy", null));
        eventRepository.save(event);
    }

    private boolean isOriginalSample(Event current, SeedEvent item) {
        if (!item.title().equals(current.getTitle()) || !item.venue().equals(current.getVenue())
                || !item.description().equals(current.getDescription()) || !item.category().equals(current.getCategory())
                || item.price().compareTo(current.getPrice()) != 0) return false;
        String counts = current.getTotalSeats() + "/" + current.getAvailableSeats();
        return switch (item.title()) {
            case "Coldplay: Music of the Spheres" -> counts.equals("800/120");
            case "Prateek Kuhad — Silhouettes Tour" -> counts.equals("300/210");
            case "Diljit Dosanjh — Dil-Luminati" -> counts.equals("700/88");
            case "RCB vs CSK — T20 Derby" -> counts.equals("600/72");
            case "Mumbai Indians vs KKR" -> counts.equals("500/310");
            case "Sunrisers vs Delhi Capitals" -> counts.equals("450/260");
            case "Pro Kabaddi — Bengaluru Bulls Home Leg" -> counts.equals("300/180");
            default -> false;
        };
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
