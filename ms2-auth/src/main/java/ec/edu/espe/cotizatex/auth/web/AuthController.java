package ec.edu.espe.cotizatex.auth.web;

import ec.edu.espe.cotizatex.auth.config.CotizatexProperties;
import ec.edu.espe.cotizatex.auth.domain.Rol;
import ec.edu.espe.cotizatex.auth.domain.Usuario;
import ec.edu.espe.cotizatex.auth.security.RsaKeyProvider;
import ec.edu.espe.cotizatex.auth.service.ApiException;
import ec.edu.espe.cotizatex.auth.service.AuthService;
import ec.edu.espe.cotizatex.auth.web.dto.Dtos.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;

@RestController
@Tag(name = "Autenticación")
public class AuthController {
    private final AuthService authService;
    private final RsaKeyProvider keys;
    private final CotizatexProperties props;

    public AuthController(AuthService authService, RsaKeyProvider keys, CotizatexProperties props) {
        this.authService = authService;
        this.keys = keys;
        this.props = props;
    }

    @Operation(summary = "Registro de cliente (RF-12). Envía un correo de verificación válido 24 h")
    @PostMapping("/registro")
    @ResponseStatus(HttpStatus.CREATED)
    public UsuarioResponse registro(@Valid @RequestBody RegistroRequest req) {
        return UsuarioResponse.de(authService.registrarCliente(req));
    }

    @Operation(summary = "Verifica el correo con el token de un solo uso (RF-12)")
    @GetMapping("/verificar")
    public MensajeResponse verificar(@RequestParam("token") String token) {
        authService.verificarCorreo(token);
        return new MensajeResponse("Correo verificado. Ya puedes iniciar sesión");
    }

    @Operation(summary = "Reenvía el correo de verificación (respuesta genérica para no revelar cuentas)")
    @PostMapping("/reenviar-verificacion")
    public MensajeResponse reenviar(@Valid @RequestBody CorreoRequest req) {
        authService.reenviarVerificacion(req.correo());
        return new MensajeResponse("Si la cuenta existe y no está verificada, te enviamos un nuevo enlace");
    }

    @Operation(summary = "Inicio de sesión solo para cuentas verificadas y activas (RF-09). Acepta correo o nombre de usuario")
    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest req) {
        return authService.login(req);
    }

    @Operation(summary = "Datos del usuario autenticado")
    @GetMapping("/me")
    public UsuarioResponse me(@AuthenticationPrincipal Jwt jwt) {
        return UsuarioResponse.de(authService.obtener(UUID.fromString(jwt.getSubject())));
    }

    @Operation(summary = "Clave pública para validar los JWT (JWKS)")
    @GetMapping("/.well-known/jwks.json")
    public Map<String, Object> jwks() {
        return keys.jwksPublico().toJSONObject();
    }

    @Operation(summary = "Datos de contacto de un usuario (uso interno de MS1 con X-Internal-Key, o ADMIN)")
    @GetMapping("/usuarios/{id}/contacto")
    public ContactoResponse contacto(@PathVariable UUID id,
                                     @RequestHeader(value = "X-Internal-Key", required = false) String claveInterna,
                                     @AuthenticationPrincipal Jwt jwt) {
        boolean esAdmin = jwt != null && jwt.getClaimAsStringList("roles") != null
                && jwt.getClaimAsStringList("roles").contains(Rol.ADMIN);
        if (!esAdmin && !claveValida(claveInterna)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Acceso denegado");
        }
        Usuario u = authService.obtener(id);
        return new ContactoResponse(u.getIdUsuario(), u.getCorreo(), u.getPersona().getNombres(), u.getPersona().getApellidos());
    }

    private boolean claveValida(String recibida) {
        if (recibida == null) return false;
        return MessageDigest.isEqual(recibida.getBytes(StandardCharsets.UTF_8),
                props.internalApiKey().getBytes(StandardCharsets.UTF_8));
    }
}
