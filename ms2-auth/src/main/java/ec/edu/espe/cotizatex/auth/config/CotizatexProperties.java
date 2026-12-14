package ec.edu.espe.cotizatex.auth.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "cotizatex")
public record CotizatexProperties(
        String appUrl,
        String mailFrom,
        String internalApiKey,
        String seedPassword,
        Jwt jwt) {

    public record Jwt(String issuer, long ttlMinutes, String keysDir) {}
}
