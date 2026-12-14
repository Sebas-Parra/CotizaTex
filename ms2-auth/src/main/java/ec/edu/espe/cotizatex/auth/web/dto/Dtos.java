package ec.edu.espe.cotizatex.auth.web.dto;

import ec.edu.espe.cotizatex.auth.domain.Usuario;
import jakarta.validation.constraints.*;

import java.util.List;
import java.util.UUID;

public final class Dtos {
    private Dtos() {}

    private static final String PATRON_CONTRASENA = "^(?=.*[A-Za-z])(?=.*\\d).{8,72}$";
    private static final String MSG_CONTRASENA = "La contraseña debe tener entre 8 y 72 caracteres, con letras y números";

    public record RegistroRequest(
            @NotBlank @Size(max = 100) String nombres,
            @NotBlank @Size(max = 100) String apellidos,
            @NotBlank @Pattern(regexp = "\\d{10}", message = "La cédula debe tener 10 dígitos") String cedulaIdentidad,
            @Size(max = 20) String telefono,
            @Size(max = 200) String direccion,
            @NotBlank @Size(min = 3, max = 50) @Pattern(regexp = "^[A-Za-z0-9._-]+$", message = "Solo letras, números, punto, guion y guion bajo") String nombreUsuario,
            @NotBlank @Email @Size(max = 150) String correo,
            @NotBlank @Pattern(regexp = PATRON_CONTRASENA, message = MSG_CONTRASENA) String contrasena) {}

    public record LoginRequest(@NotBlank String correo, @NotBlank String contrasena) {}

    public record CorreoRequest(@NotBlank @Email String correo) {}

    public record ActivarEncargadoRequest(
            @NotBlank String token,
            @NotBlank @Pattern(regexp = PATRON_CONTRASENA, message = MSG_CONTRASENA) String contrasena) {}

    public record EncargadoRequest(
            @NotBlank @Size(max = 100) String nombres,
            @NotBlank @Size(max = 100) String apellidos,
            @NotBlank @Pattern(regexp = "\\d{10}", message = "La cédula debe tener 10 dígitos") String cedulaIdentidad,
            @Size(max = 20) String telefono,
            @NotBlank @Size(min = 3, max = 50) @Pattern(regexp = "^[A-Za-z0-9._-]+$") String nombreUsuario,
            @NotBlank @Email @Size(max = 150) String correo) {}

    public record LoginResponse(String accessToken, String tokenType, long expiraEnSegundos, UsuarioResponse usuario) {}

    public record MensajeResponse(String mensaje) {}

    public record UsuarioResponse(UUID idUsuario, String nombreUsuario, String correo, String nombres, String apellidos,
                                  String cedulaIdentidad, String telefono, boolean estadoActivo, boolean correoVerificado,
                                  List<String> roles) {
        public static UsuarioResponse de(Usuario u) {
            var p = u.getPersona();
            return new UsuarioResponse(u.getIdUsuario(), u.getNombreUsuario(), u.getCorreo(), p.getNombres(),
                    p.getApellidos(), p.getCedulaIdentidad(), p.getTelefono(), u.isEstadoActivo(),
                    u.isCorreoVerificado(), u.nombresRoles());
        }
    }

    public record ContactoResponse(UUID idUsuario, String correo, String nombres, String apellidos) {}
}
