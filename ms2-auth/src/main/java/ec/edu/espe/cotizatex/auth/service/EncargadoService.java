package ec.edu.espe.cotizatex.auth.service;

import ec.edu.espe.cotizatex.auth.domain.*;
import ec.edu.espe.cotizatex.auth.repository.*;
import ec.edu.espe.cotizatex.auth.web.dto.Dtos.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class EncargadoService {
    private final AuthService auth;
    private final UsuarioRepository usuarios;
    private final PersonaRepository personas;
    private final PasswordEncoder passwordEncoder;
    private final CorreoService correoService;

    public EncargadoService(AuthService auth, UsuarioRepository usuarios, PersonaRepository personas,
                            PasswordEncoder passwordEncoder, CorreoService correoService) {
        this.auth = auth;
        this.usuarios = usuarios;
        this.personas = personas;
        this.passwordEncoder = passwordEncoder;
        this.correoService = correoService;
    }

    @Transactional(readOnly = true)
    public List<Usuario> listar() { return usuarios.findByRol(Rol.PRODUCCION); }

    /** Crea la cuenta inactiva y sin contraseña utilizable; se activa con el enlace del correo. */
    @Transactional
    public Usuario crear(EncargadoRequest req) {
        auth.validarNuevaPersona(req.cedulaIdentidad(), req.correo(), req.nombreUsuario());
        Persona persona = new Persona(req.nombres().trim(), req.apellidos().trim(), req.cedulaIdentidad(),
                AuthService.vacioANull(req.telefono()), null);
        personas.save(persona);
        String hashInutilizable = passwordEncoder.encode(UUID.randomUUID().toString());
        Usuario usuario = new Usuario(persona, req.nombreUsuario().trim(), AuthService.normalizar(req.correo()),
                hashInutilizable, false, false);
        usuario.asignarRol(auth.rol(Rol.PRODUCCION));
        usuarios.save(usuario);
        String token = auth.crearToken(usuario.getIdUsuario(), TipoToken.ACTIVACION_ENCARGADO);
        correoService.enviarActivacionEncargado(usuario.getCorreo(), persona.getNombres(), token);
        return usuario;
    }

    @Transactional
    public void activar(ActivarEncargadoRequest req) {
        TokenVerificacion token = auth.tokenValido(req.token(), TipoToken.ACTIVACION_ENCARGADO);
        Usuario usuario = auth.obtener(token.getIdUsuario());
        usuario.cambiarContrasena(passwordEncoder.encode(req.contrasena()));
        usuario.verificarCorreo();
        usuario.activar();
        token.marcarUsado();
    }

    @Transactional
    public Usuario desactivar(UUID id) {
        Usuario usuario = encargado(id);
        usuario.desactivar();
        return usuario;
    }

    @Transactional
    public Usuario reactivar(UUID id) {
        Usuario usuario = encargado(id);
        if (!usuario.isCorreoVerificado()) {
            throw new ApiException(HttpStatus.CONFLICT, "El encargado aún no ha activado su cuenta con el enlace del correo");
        }
        usuario.activar();
        return usuario;
    }

    @Transactional
    public void reenviarActivacion(UUID id) {
        Usuario usuario = encargado(id);
        if (usuario.isCorreoVerificado()) {
            throw new ApiException(HttpStatus.CONFLICT, "La cuenta ya fue activada");
        }
        String token = auth.crearToken(usuario.getIdUsuario(), TipoToken.ACTIVACION_ENCARGADO);
        correoService.enviarActivacionEncargado(usuario.getCorreo(), usuario.getPersona().getNombres(), token);
    }

    private Usuario encargado(UUID id) {
        Usuario usuario = auth.obtener(id);
        if (!usuario.tieneRol(Rol.PRODUCCION)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Encargado no encontrado");
        }
        return usuario;
    }
}
