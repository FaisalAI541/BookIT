package com.bookit.backend.model;

import jakarta.persistence.Embeddable;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** One event is one performance. A release key groups performances across venues. */
@Embeddable
public record Screening(
        @NotBlank @Pattern(regexp = "[a-z0-9-]{1,80}") String releaseKey,
        @NotBlank @Size(max = 40) String language,
        @NotBlank @Size(max = 40) String projection,
        @NotBlank @Size(max = 60) String auditorium,
        @Size(max = 255) String starring,
        @Pattern(regexp = "https://(www[.])?(youtube[.]com/watch[?]v=|youtu[.]be/)[a-zA-Z0-9_-]{11}") String trailer
) {
    public Screening {
        if (auditorium != null) auditorium = auditorium.trim();
    }
}
