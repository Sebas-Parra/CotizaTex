package ec.edu.espe.cotizatex.auth.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "token_verificacion")
public class TokenVerificacion {
    @Id
    private UUID id;

    @Column(name = "id_usuario", nullable = false)
    private UUID idUsuario;

    @Column(nullable = false, unique = true, length = 100)
    private String token;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private TipoToken tipo;

    @Column(name = "expira_en", nullable = false)
    private Instant expiraEn;

    @Column(nullable = false)
    private boolean usado;

    protected TokenVerificacion() {}

    public TokenVerificacion(UUID idUsuario, String token, TipoToken tipo, Instant expiraEn) {
        this.id = UUID.randomUUID();
        this.idUsuario = idUsuario;
        this.token = token;
        this.tipo = tipo;
        this.expiraEn = expiraEn;
        this.usado = false;
    }

    public boolean esValido(Instant ahora) { return !usado && ahora.isBefore(expiraEn); }
    public void marcarUsado() { this.usado = true; }

    public UUID getId() { return id; }
    public UUID getIdUsuario() { return idUsuario; }
    public String getToken() { return token; }
    public TipoToken getTipo() { return tipo; }
    public Instant getExpiraEn() { return expiraEn; }
    public boolean isUsado() { return usado; }
}
