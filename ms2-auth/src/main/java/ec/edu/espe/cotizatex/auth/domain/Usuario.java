package ec.edu.espe.cotizatex.auth.domain;

import jakarta.persistence.*;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "usuario")
public class Usuario {
    @Id
    @Column(name = "id_usuario")
    private UUID idUsuario;

    @OneToOne(fetch = FetchType.EAGER, cascade = CascadeType.PERSIST, optional = false)
    @JoinColumn(name = "id_persona", nullable = false, unique = true)
    private Persona persona;

    @Column(name = "nombre_usuario", nullable = false, unique = true, length = 50)
    private String nombreUsuario;

    @Column(nullable = false, unique = true, length = 150)
    private String correo;

    @Column(name = "contrasena_hash", nullable = false, length = 100)
    private String contrasenaHash;

    @Column(name = "estado_activo", nullable = false)
    private boolean estadoActivo;

    @Column(name = "correo_verificado", nullable = false)
    private boolean correoVerificado;

    @OneToMany(mappedBy = "usuario", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    private Set<UsuarioRol> roles = new HashSet<>();

    protected Usuario() {}

    public Usuario(Persona persona, String nombreUsuario, String correo, String contrasenaHash,
                   boolean estadoActivo, boolean correoVerificado) {
        this.idUsuario = UUID.randomUUID();
        this.persona = persona;
        this.nombreUsuario = nombreUsuario;
        this.correo = correo;
        this.contrasenaHash = contrasenaHash;
        this.estadoActivo = estadoActivo;
        this.correoVerificado = correoVerificado;
    }

    public void asignarRol(Rol rol) { roles.add(new UsuarioRol(this, rol)); }

    public List<String> nombresRoles() {
        return roles.stream().map(r -> r.getRol().getNombreRol()).sorted().toList();
    }

    public boolean tieneRol(String nombreRol) { return nombresRoles().contains(nombreRol); }

    public void verificarCorreo() { this.correoVerificado = true; }
    public void activar() { this.estadoActivo = true; }
    public void desactivar() { this.estadoActivo = false; }
    public void cambiarContrasena(String hash) { this.contrasenaHash = hash; }

    public UUID getIdUsuario() { return idUsuario; }
    public Persona getPersona() { return persona; }
    public String getNombreUsuario() { return nombreUsuario; }
    public String getCorreo() { return correo; }
    public String getContrasenaHash() { return contrasenaHash; }
    public boolean isEstadoActivo() { return estadoActivo; }
    public boolean isCorreoVerificado() { return correoVerificado; }
}
