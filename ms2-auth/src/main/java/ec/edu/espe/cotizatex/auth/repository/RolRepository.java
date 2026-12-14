package ec.edu.espe.cotizatex.auth.repository;

import ec.edu.espe.cotizatex.auth.domain.Rol;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface RolRepository extends JpaRepository<Rol, Integer> {
    Optional<Rol> findByNombreRol(String nombreRol);
}
