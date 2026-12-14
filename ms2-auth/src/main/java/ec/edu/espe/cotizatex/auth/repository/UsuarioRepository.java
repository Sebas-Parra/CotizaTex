package ec.edu.espe.cotizatex.auth.repository;

import ec.edu.espe.cotizatex.auth.domain.Usuario;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UsuarioRepository extends JpaRepository<Usuario, UUID> {
    Optional<Usuario> findByCorreoIgnoreCase(String correo);
    Optional<Usuario> findByNombreUsuarioIgnoreCase(String nombreUsuario);
    boolean existsByCorreoIgnoreCase(String correo);
    boolean existsByNombreUsuarioIgnoreCase(String nombreUsuario);

    @Query("select distinct u from Usuario u join u.roles ur where ur.rol.nombreRol = :rol order by u.correo")
    List<Usuario> findByRol(String rol);
}
