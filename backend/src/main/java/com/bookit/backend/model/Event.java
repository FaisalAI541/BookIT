package com.bookit.backend.model;

    import jakarta.persistence.Column;
    import jakarta.persistence.Entity;
    import jakarta.persistence.GeneratedValue;
    import jakarta.persistence.GenerationType;
    import jakarta.persistence.Id;
    import jakarta.persistence.PrePersist;
    import jakarta.persistence.Table;
    import java.math.BigDecimal;
    import java.time.LocalDateTime;

    @Entity
    @Table(name = "events", uniqueConstraints = @jakarta.persistence.UniqueConstraint(
            name = "uk_screening_slot", columnNames = {"venue", "auditorium", "event_date"}))
    public class Event {

        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;

        @Column(nullable = false)
        private String title;

        @Column(length = 1000)
        private String description;

        @Column(nullable = false)
        private String venue;

        @Column(nullable = false)
        private LocalDateTime eventDate;

        @Column(nullable = false)
        private Integer totalSeats;

        @Column(nullable = false)
        private Integer availableSeats;

        @Column(nullable = false, precision = 10, scale = 2)
        private BigDecimal price;

        @jakarta.persistence.Embedded
        private DemandRule demandRule;

        public DemandRule getDemandRule() {
            return demandRule == null ? DemandRule.FIXED : demandRule;
        }

        public void setDemandRule(DemandRule rule) { demandRule = rule; }

        public int demandPercent() {
            return getDemandRule().percent(totalSeats, availableSeats);
        }

        public long currentPricePaise() {
            return price.multiply(BigDecimal.valueOf(demandPercent()))
                    .setScale(0, java.math.RoundingMode.HALF_UP).longValueExact();
        }

        @org.hibernate.annotations.ColumnDefault("'OTHER'")
        @Column(nullable = false, length = 40)
        private String category = "OTHER";

        @Column(nullable = false, updatable = false)
        private LocalDateTime createdAt;

        @jakarta.persistence.Embedded
        private Screening screening;

        public Screening getScreening() { return screening; }

        public void setScreening(Screening screening) { this.screening = screening; }

        protected Event() {
        }

        public Event(
                String title,
                String description,
                String venue,
                LocalDateTime eventDate,
                Integer totalSeats,
                BigDecimal price) {
            this(title, description, venue, eventDate, totalSeats, price, "OTHER");
        }

        public Event(
                String title,
                String description,
                String venue,
                LocalDateTime eventDate,
                Integer totalSeats,
                BigDecimal price,
                String category) {
            this.title = title;
            this.description = description;
            this.venue = venue;
            this.eventDate = eventDate;
            this.totalSeats = totalSeats;
            this.availableSeats = totalSeats;
            this.price = price;
            this.category = normalizeCategory(category);
        }

        private static String normalizeCategory(String value) {
            if (value == null || value.isBlank()) {
                return "OTHER";
            }
            return value.trim().toUpperCase();
        }

        @PrePersist
        protected void onCreate() {
            this.createdAt = LocalDateTime.now();
        }

        public Long getId() {
            return id;
        }

        public String getTitle() {
            return title;
        }

        public void setTitle(String title) {
            this.title = title;
        }

        public String getDescription() {
            return description;
        }

        public void setDescription(String description) {
            this.description = description;
        }

        public String getVenue() {
            return venue;
        }

        public void setVenue(String venue) {
            this.venue = venue;
        }

        public LocalDateTime getEventDate() {
            return eventDate;
        }

        public void setEventDate(LocalDateTime eventDate) {
            this.eventDate = eventDate;
        }

        public Integer getTotalSeats() {
            return totalSeats;
        }

        public void setTotalSeats(Integer totalSeats) {
            this.totalSeats = totalSeats;
        }

        public Integer getAvailableSeats() {
            return availableSeats;
        }

        public void setAvailableSeats(Integer availableSeats) {
            this.availableSeats = availableSeats;
        }

        public BigDecimal getPrice() {
            return price;
        }

        public void setPrice(BigDecimal price) {
            this.price = price;
        }

        public String getCategory() {
            return category == null || category.isBlank() ? "OTHER" : category;
        }

        public void setCategory(String category) {
            this.category = normalizeCategory(category);
        }

        public LocalDateTime getCreatedAt() {
            return createdAt;
        }
    }
