package ec.edu.espe.cotizatex.auth.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "usuario_rol")
public class UsuarioRol {
    @EmbeddedId
    private UsuarioRolId id;

    @ManyToOne(fetch = FetchType.LAZY)
    @MapsId("idUsuario")
    @JoinColumn(name = "id_usuario")
    private Usuario usuario;

    @ManyToOne(fetch = FetchType.EAGER)
    @MapsId("idRol")
    @JoinColumn(name = "id_rol")
    private Rol rol;

    @Column(name = "fecha_asignacion", nullable = false)
    private Instant fechaAsignacion;

    protected UsuarioRol() {}

    public UsuarioRol(Usuario usuario, Rol rol) {
        this.id = new UsuarioRolId(usuario.getIdUsuario(), rol.getIdRol());
        this.usuario = usuario;
        this.rol = rol;
        this.fechaAsignacion = Instant.now();
    }

    public Rol getRol() { return rol; }
    public Instant getFechaAsignacion() { return fechaAsignacion; }
}
