package ec.edu.espe.cotizatex.auth.repository;

import ec.edu.espe.cotizatex.auth.domain.TokenVerificacion;
import ec.edu.espe.cotizatex.auth.domain.TipoToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import java.util.Optional;
import java.util.UUID;

public interface TokenVerificacionRepository extends JpaRepository<TokenVerificacion, UUID> {
    Optional<TokenVerificacion> findByToken(String token);

    @Modifying
    @Query("update TokenVerificacion t set t.usado = true where t.idUsuario = :idUsuario and t.tipo = :tipo and t.usado = false")
    int invalidarPendientes(UUID idUsuario, TipoToken tipo);
}
