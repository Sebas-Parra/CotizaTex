package ec.edu.espe.cotizatex.auth.security;

import ec.edu.espe.cotizatex.auth.config.CotizatexProperties;
import ec.edu.espe.cotizatex.auth.domain.Rol;
import ec.edu.espe.cotizatex.auth.service.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

@Component
public class AutorizadorInterno {
    private final CotizatexProperties props;

    public AutorizadorInterno(CotizatexProperties props) {
        this.props = props;
    }

    public void verificarAdminOClaveInterna(Jwt jwt, String claveRecibida) {
        if (esAdmin(jwt) || claveValida(claveRecibida)) {
            return;
        }
        throw new ApiException(HttpStatus.FORBIDDEN, "Acceso denegado");
    }

    private boolean esAdmin(Jwt jwt) {
        if (jwt == null) {
            return false;
        }
        List<String> roles = jwt.getClaimAsStringList("roles");
        return roles != null && roles.contains(Rol.ADMIN);
    }

    private boolean claveValida(String recibida) {
        String esperada = props.internalApiKey();
        if (recibida == null || recibida.isBlank() || esperada == null || esperada.isBlank()) {
            return false;
        }
        return MessageDigest.isEqual(
                recibida.getBytes(StandardCharsets.UTF_8),
                esperada.getBytes(StandardCharsets.UTF_8)
        );
    }
}
