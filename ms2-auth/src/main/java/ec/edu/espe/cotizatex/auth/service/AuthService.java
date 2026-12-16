package ec.edu.espe.cotizatex.auth.service;

import ec.edu.espe.cotizatex.auth.domain.*;
import ec.edu.espe.cotizatex.auth.repository.*;
import ec.edu.espe.cotizatex.auth.security.JwtService;
import ec.edu.espe.cotizatex.auth.web.dto.Dtos.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Locale;
import java.util.UUID;

@Service
public class AuthService {
    public static final Duration VIGENCIA_TOKEN = Duration.ofHours(24);
    private static final SecureRandom RANDOM = new SecureRandom();
    /** V-04: 5 intentos fallidos de inicio de sesión por correo/usuario cada 15 minutos. */
    public static final int MAX_LOGIN_FALLIDOS = 5;
    /** V-04: máximo 3 reenvíos del correo de verificación por dirección cada 15 minutos. */
    public static final int MAX_REENVIOS = 3;

    private final LimitadorIntentos loginFallidos = new LimitadorIntentos(MAX_LOGIN_FALLIDOS,
            Duration.ofMinutes(15), Clock.systemUTC(), "Demasiados intentos fallidos de inicio de sesión");
    private final LimitadorIntentos reenvios = new LimitadorIntentos(MAX_REENVIOS,
            Duration.ofMinutes(15), Clock.systemUTC(), "Ya enviamos varios correos de verificación");

    private final UsuarioRepository usuarios;
    private final PersonaRepository personas;
    private final RolRepository roles;
    private final TokenVerificacionRepository tokens;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final CorreoService correoService;

    public AuthService(UsuarioRepository usuarios, PersonaRepository personas, RolRepository roles,
                       TokenVerificacionRepository tokens, PasswordEncoder passwordEncoder,
                       JwtService jwtService, CorreoService correoService) {
        this.usuarios = usuarios;
        this.personas = personas;
        this.roles = roles;
        this.tokens = tokens;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.correoService = correoService;
    }

    @Transactional
    public Usuario registrarCliente(RegistroRequest req) {
        validarNuevaPersona(req.cedulaIdentidad(), req.correo(), req.nombreUsuario());
        Persona persona = new Persona(req.nombres().trim(), req.apellidos().trim(), req.cedulaIdentidad(),
                vacioANull(req.telefono()), vacioANull(req.direccion()));
        personas.save(persona);
        Usuario usuario = new Usuario(persona, req.nombreUsuario().trim(), normalizar(req.correo()),
                passwordEncoder.encode(req.contrasena()), true, false);
        usuario.asignarRol(rol(Rol.CLIENTE));
        usuarios.save(usuario);
        String token = crearToken(usuario.getIdUsuario(), TipoToken.VERIFICACION);
        correoService.enviarVerificacion(usuario.getCorreo(), persona.getNombres(), token);
        return usuario;
    }

    @Transactional
    public void verificarCorreo(String valor) {
        TokenVerificacion token = tokenValido(valor, TipoToken.VERIFICACION);
        Usuario usuario = usuarios.findById(token.getIdUsuario())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));
        usuario.verificarCorreo();
        token.marcarUsado();
    }

    @Transactional
    public void reenviarVerificacion(String correo) {
        // Se cuenta aunque el correo no exista, para no revelar qué cuentas están registradas.
        reenvios.consumir(normalizar(correo));
        usuarios.findByCorreoIgnoreCase(normalizar(correo))
                .filter(u -> !u.isCorreoVerificado() && u.tieneRol(Rol.CLIENTE))
                .ifPresent(u -> {
                    tokens.invalidarPendientes(u.getIdUsuario(), TipoToken.VERIFICACION);
                    String token = crearToken(u.getIdUsuario(), TipoToken.VERIFICACION);
                    correoService.enviarVerificacion(u.getCorreo(), u.getPersona().getNombres(), token);
                });
    }

    @Transactional(readOnly = true)
    public LoginResponse login(LoginRequest req) {
        String identificador = req.correo().trim();
        loginFallidos.verificar(identificador);
        Usuario usuario = (identificador.contains("@")
                ? usuarios.findByCorreoIgnoreCase(normalizar(identificador))
                : usuarios.findByNombreUsuarioIgnoreCase(identificador))
                .filter(u -> passwordEncoder.matches(req.contrasena(), u.getContrasenaHash()))
                .orElseThrow(() -> {
                    loginFallidos.registrar(identificador);
                    return new ApiException(HttpStatus.UNAUTHORIZED, "Correo o contraseña incorrectos");
                });
        loginFallidos.reiniciar(identificador);
        if (!usuario.isCorreoVerificado()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Debes verificar tu correo antes de iniciar sesión");
        }
        if (!usuario.isEstadoActivo()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Tu cuenta está desactivada. Contacta al administrador");
        }
        return new LoginResponse(jwtService.emitir(usuario), "Bearer", jwtService.ttlSegundos(),
                UsuarioResponse.de(usuario));
    }

    @Transactional(readOnly = true)
    public Usuario obtener(UUID idUsuario) {
        return usuarios.findById(idUsuario)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));
    }

    // ---- utilidades compartidas con EncargadoService ----

    void validarNuevaPersona(String cedula, String correo, String nombreUsuario) {
        if (!CedulaEcuatoriana.esValida(cedula)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "La cédula de identidad no es válida");
        }
        if (personas.existsByCedulaIdentidad(cedula)) {
            throw new ApiException(HttpStatus.CONFLICT, "Ya existe una cuenta con esa cédula");
        }
        if (usuarios.existsByCorreoIgnoreCase(normalizar(correo))) {
            throw new ApiException(HttpStatus.CONFLICT, "Ya existe una cuenta con ese correo");
        }
        if (usuarios.existsByNombreUsuarioIgnoreCase(nombreUsuario.trim())) {
            throw new ApiException(HttpStatus.CONFLICT, "El nombre de usuario ya está en uso");
        }
    }

    Rol rol(String nombre) {
        return roles.findByNombreRol(nombre)
                .orElseThrow(() -> new IllegalStateException("Rol no sembrado: " + nombre));
    }

    String crearToken(UUID idUsuario, TipoToken tipo) {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String valor = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tokens.save(new TokenVerificacion(idUsuario, valor, tipo, Instant.now().plus(VIGENCIA_TOKEN)));
        return valor;
    }

    TokenVerificacion tokenValido(String valor, TipoToken tipo) {
        TokenVerificacion token = tokens.findByToken(valor == null ? "" : valor)
                .filter(t -> t.getTipo() == tipo)
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "El enlace no es válido"));
        if (token.isUsado()) {
            throw new ApiException(HttpStatus.GONE, "El enlace ya fue utilizado");
        }
        if (!token.esValido(Instant.now())) {
            throw new ApiException(HttpStatus.GONE, "El enlace expiró. Solicita uno nuevo");
        }
        return token;
    }

    static String normalizar(String correo) { return correo.trim().toLowerCase(Locale.ROOT); }

    static String vacioANull(String s) { return s == null || s.isBlank() ? null : s.trim(); }
}
