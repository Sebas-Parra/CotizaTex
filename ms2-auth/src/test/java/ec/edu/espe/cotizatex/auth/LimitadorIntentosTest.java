package ec.edu.espe.cotizatex.auth;

import ec.edu.espe.cotizatex.auth.service.ApiException;
import ec.edu.espe.cotizatex.auth.service.LimitadorIntentos;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** V-04: límites de uso por usuario (política de seguridad n.º 8). */
class LimitadorIntentosTest {

    /** Reloj que se puede adelantar a mano. */
    static class RelojManual extends Clock {
        Instant ahora = Instant.parse("2026-12-16T12:00:00Z");
        void avanzar(Duration d) { ahora = ahora.plus(d); }
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return ahora; }
    }

    private RelojManual reloj;
    private LimitadorIntentos limitador;

    @BeforeEach
    void preparar() {
        reloj = new RelojManual();
        limitador = new LimitadorIntentos(3, Duration.ofMinutes(15), reloj, "Demasiados intentos");
    }

    @Test
    @DisplayName("LIM-01 · Permite eventos por debajo del máximo")
    void permiteBajoElMaximo() {
        limitador.registrar("ana@correo.com");
        limitador.registrar("ana@correo.com");
        assertThatCode(() -> limitador.verificar("ana@correo.com")).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("LIM-02 · Al llegar al máximo responde 429 con los minutos de espera")
    void bloqueaAlLlegarAlMaximo() {
        for (int i = 0; i < 3; i++) limitador.registrar("ana@correo.com");
        assertThatThrownBy(() -> limitador.verificar("ana@correo.com"))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> assertThat(((ApiException) e).getStatus()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS))
                .hasMessageContaining("15 min");
    }

    @Test
    @DisplayName("LIM-03 · La clave no distingue mayúsculas ni espacios")
    void claveNormalizada() {
        limitador.registrar("Ana@Correo.com ");
        limitador.registrar("ana@correo.com");
        limitador.registrar(" ANA@CORREO.COM");
        assertThatThrownBy(() -> limitador.verificar("ana@correo.com")).isInstanceOf(ApiException.class);
    }

    @Test
    @DisplayName("LIM-04 · Los eventos fuera de la ventana dejan de contar")
    void ventanaDeslizante() {
        for (int i = 0; i < 3; i++) limitador.registrar("ana@correo.com");
        reloj.avanzar(Duration.ofMinutes(15));
        assertThatCode(() -> limitador.verificar("ana@correo.com")).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("LIM-05 · Reiniciar olvida la clave (login correcto)")
    void reiniciar() {
        for (int i = 0; i < 3; i++) limitador.registrar("ana@correo.com");
        limitador.reiniciar("ana@correo.com");
        assertThatCode(() -> limitador.verificar("ana@correo.com")).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("LIM-06 · Cada clave tiene su propio contador")
    void clavesIndependientes() {
        for (int i = 0; i < 3; i++) limitador.registrar("ana@correo.com");
        assertThatCode(() -> limitador.verificar("luis@correo.com")).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("LIM-07 · consumir() cuenta el evento y bloquea al superar el máximo")
    void consumir() {
        limitador.consumir("ana@correo.com");
        limitador.consumir("ana@correo.com");
        limitador.consumir("ana@correo.com");
        assertThatThrownBy(() -> limitador.consumir("ana@correo.com")).isInstanceOf(ApiException.class);
    }

    @Test
    @DisplayName("LIM-08 · Rechaza un máximo menor a 1")
    void maximoInvalido() {
        assertThatThrownBy(() -> new LimitadorIntentos(0, Duration.ofMinutes(1), reloj, "x"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
