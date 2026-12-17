package ec.edu.espe.cotizatex.auth.service;

import org.springframework.http.HttpStatus;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;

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

    public void verificar(String clave) {
        Deque<Instant> cola = eventos.get(normalizar(clave));
        if (cola == null) return;
        synchronized (cola) {
            depurar(cola);
            if (cola.size() >= maximo) {
                long segundos = Duration.between(reloj.instant(), cola.peekFirst().plus(ventana)).toSeconds();
                long minutos = Math.max(1, (segundos + 59) / 60);
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                        mensaje + ". Intenta de nuevo en " + minutos + " min");
            }
        }
    }

    public void registrar(String clave) {
        Deque<Instant> cola = eventos.computeIfAbsent(normalizar(clave), k -> new ArrayDeque<>());
        synchronized (cola) {
            depurar(cola);
            cola.addLast(reloj.instant());
        }
    }

    public void consumir(String clave) {
        verificar(clave);
        registrar(clave);
    }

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
