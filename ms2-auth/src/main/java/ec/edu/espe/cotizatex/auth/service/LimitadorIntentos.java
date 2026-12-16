package ec.edu.espe.cotizatex.auth.service;

import org.springframework.http.HttpStatus;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Política de seguridad n.º 8 / V-04 (Taller de vulnerabilidades): limita los eventos por clave
 * (correo o usuario) dentro de una ventana deslizante. Se guarda en memoria porque MS2 corre en
 * una sola instancia; al reiniciar el servicio los contadores empiezan de cero.
 */
public class LimitadorIntentos {
    private final int maximo;
    private final Duration ventana;
    private final Clock reloj;
    private final String mensaje;
    private final ConcurrentHashMap<String, Deque<Instant>> eventos = new ConcurrentHashMap<>();

    public LimitadorIntentos(int maximo, Duration ventana, Clock reloj, String mensaje) {
        if (maximo < 1) throw new IllegalArgumentException("maximo debe ser ≥ 1");
        this.maximo = maximo;
        this.ventana = ventana;
        this.reloj = reloj;
        this.mensaje = mensaje;
    }

    /** Lanza 429 si la clave ya alcanzó el máximo de eventos en la ventana. */
    public void verificar(String clave) {
        Deque<Instant> cola = eventos.get(normalizar(clave));
        if (cola == null) return;
        synchronized (cola) {
            depurar(cola);
            if (cola.size() >= maximo) {
                long segundos = Duration.between(reloj.instant(), cola.peekFirst().plus(ventana)).toSeconds();
                long minutos = Math.max(1, (segundos + 59) / 60); // redondeo hacia arriba
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                        mensaje + ". Intenta de nuevo en " + minutos + " min");
            }
        }
    }

    /** Registra un evento (p. ej., un login fallido o un correo enviado). */
    public void registrar(String clave) {
        Deque<Instant> cola = eventos.computeIfAbsent(normalizar(clave), k -> new ArrayDeque<>());
        synchronized (cola) {
            depurar(cola);
            cola.addLast(reloj.instant());
        }
    }

    /** Verifica y registra en un solo paso (para acciones que cuentan siempre, como reenviar correos). */
    public void consumir(String clave) {
        verificar(clave);
        registrar(clave);
    }

    /** Olvida la clave (p. ej., tras un login correcto). */
    public void reiniciar(String clave) {
        eventos.remove(normalizar(clave));
    }

    private void depurar(Deque<Instant> cola) {
        Instant limite = reloj.instant().minus(ventana);
        while (!cola.isEmpty() && !cola.peekFirst().isAfter(limite)) {
            cola.pollFirst();
        }
    }

    private static String normalizar(String clave) {
        return clave == null ? "" : clave.trim().toLowerCase(Locale.ROOT);
    }
}
