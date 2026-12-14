package ec.edu.espe.cotizatex.auth.security;

import ec.edu.espe.cotizatex.auth.config.CotizatexProperties;
import ec.edu.espe.cotizatex.auth.domain.Usuario;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

@Service
public class JwtService {
    private final JwtEncoder encoder;
    private final CotizatexProperties props;
    private final RsaKeyProvider keys;

    public JwtService(JwtEncoder encoder, CotizatexProperties props, RsaKeyProvider keys) {
        this.encoder = encoder;
        this.props = props;
        this.keys = keys;
    }

    public String emitir(Usuario usuario) {
        Instant ahora = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(props.jwt().issuer())
                .subject(usuario.getIdUsuario().toString())
                .issuedAt(ahora)
                .expiresAt(ahora.plus(props.jwt().ttlMinutes(), ChronoUnit.MINUTES))
                .claim("roles", usuario.nombresRoles())
                .claim("email", usuario.getCorreo())
                .claim("nombre", usuario.getPersona().nombreCompleto())
                .build();
        JwsHeader header = JwsHeader.with(SignatureAlgorithm.RS256).keyId(keys.getRsaKey().getKeyID()).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }

    public long ttlSegundos() { return props.jwt().ttlMinutes() * 60; }
}
