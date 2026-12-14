package ec.edu.espe.cotizatex.auth.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.io.Serializable;
import java.util.Objects;
import java.util.UUID;

@Embeddable
public class UsuarioRolId implements Serializable {
    @Column(name = "id_usuario")
    private UUID idUsuario;

    @Column(name = "id_rol")
    private Integer idRol;

    protected UsuarioRolId() {}

    public UsuarioRolId(UUID idUsuario, Integer idRol) {
        this.idUsuario = idUsuario;
        this.idRol = idRol;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof UsuarioRolId that)) return false;
        return Objects.equals(idUsuario, that.idUsuario) && Objects.equals(idRol, that.idRol);
    }

    @Override
    public int hashCode() { return Objects.hash(idUsuario, idRol); }
}
