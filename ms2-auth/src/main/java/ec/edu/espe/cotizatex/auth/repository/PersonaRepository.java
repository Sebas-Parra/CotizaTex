package ec.edu.espe.cotizatex.auth.repository;

import ec.edu.espe.cotizatex.auth.domain.Persona;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface PersonaRepository extends JpaRepository<Persona, UUID> {
    boolean existsByCedulaIdentidad(String cedulaIdentidad);
}
