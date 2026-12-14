package ec.edu.espe.cotizatex.auth;

import ec.edu.espe.cotizatex.auth.domain.CedulaEcuatoriana;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

class CedulaEcuatorianaTest {

    @ParameterizedTest
    @ValueSource(strings = {"1710034065", "1713175071", "0102030400", "1750123455"})
    void aceptaCedulasValidas(String cedula) {
        assertThat(CedulaEcuatoriana.esValida(cedula)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"1710034066", "0102030405", "2510034065", "1790034065", "171003406", "17100340651", "abcdefghij"})
    void rechazaCedulasInvalidas(String cedula) {
        assertThat(CedulaEcuatoriana.esValida(cedula)).isFalse();
    }

    @Test
    void rechazaNulo() {
        assertThat(CedulaEcuatoriana.esValida(null)).isFalse();
    }
}
