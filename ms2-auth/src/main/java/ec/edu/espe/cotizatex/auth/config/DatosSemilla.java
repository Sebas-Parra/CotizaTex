package ec.edu.espe.cotizatex.auth.config;

import ec.edu.espe.cotizatex.auth.domain.Persona;
import ec.edu.espe.cotizatex.auth.domain.Rol;
import ec.edu.espe.cotizatex.auth.domain.Usuario;
import ec.edu.espe.cotizatex.auth.repository.PersonaRepository;
import ec.edu.espe.cotizatex.auth.repository.RolRepository;
import ec.edu.espe.cotizatex.auth.repository.UsuarioRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Siembra roles y usuarios de prueba de forma idempotente. */
@Component
public class DatosSemilla implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(DatosSemilla.class);

    private final RolRepository roles;
    private final UsuarioRepository usuarios;
    private final PersonaRepository personas;
    private final PasswordEncoder encoder;
    private final CotizatexProperties props;

    public DatosSemilla(RolRepository roles, UsuarioRepository usuarios, PersonaRepository personas,
                        PasswordEncoder encoder, CotizatexProperties props) {
        this.roles = roles;
        this.usuarios = usuarios;
        this.personas = personas;
        this.encoder = encoder;
        this.props = props;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        rol(Rol.CLIENTE, "Cliente que arma y acepta cotizaciones");
        rol(Rol.ADMIN, "Emprendedor: revisa cotizaciones, pagos y catálogo");
        rol(Rol.PRODUCCION, "Encargado de producción: actualiza estados del pedido");

        // Cédulas de prueba válidas según el algoritmo módulo 10
        usuario("admin@cotizatex.local", "admin", "Administrador", "CotizaTex", "1710034065", Rol.ADMIN);
        usuario("produccion@cotizatex.local", "produccion", "Encargado", "Producción", "1713175071", Rol.PRODUCCION);
        usuario("cliente@cotizatex.local", "cliente", "Cliente", "Demo", "0102030400", Rol.CLIENTE);
    }

    private void rol(String nombre, String descripcion) {
        if (roles.findByNombreRol(nombre).isEmpty()) roles.save(new Rol(nombre, descripcion));
    }

    private void usuario(String correo, String nombreUsuario, String nombres, String apellidos, String cedula, String rol) {
        if (usuarios.existsByCorreoIgnoreCase(correo)) return;
        Persona p = personas.save(new Persona(nombres, apellidos, cedula, null, null));
        Usuario u = new Usuario(p, nombreUsuario, correo, encoder.encode(props.seedPassword()), true, true);
        u.asignarRol(roles.findByNombreRol(rol).orElseThrow());
        usuarios.save(u);
        log.info("Usuario semilla creado: {} ({})", correo, rol);
    }
}
