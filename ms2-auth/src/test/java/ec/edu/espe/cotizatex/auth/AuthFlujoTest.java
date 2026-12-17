package ec.edu.espe.cotizatex.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ec.edu.espe.cotizatex.auth.domain.TipoToken;
import ec.edu.espe.cotizatex.auth.domain.TokenVerificacion;
import ec.edu.espe.cotizatex.auth.repository.TokenVerificacionRepository;
import ec.edu.espe.cotizatex.auth.repository.UsuarioRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthFlujoTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired UsuarioRepository usuarios;
    @Autowired TokenVerificacionRepository tokens;
    @MockBean JavaMailSender mailSender;

    @org.junit.jupiter.api.BeforeEach
    void prepararCorreo() {
        org.mockito.Mockito.when(mailSender.createMimeMessage())
                .thenAnswer(inv -> new MimeMessage((Session) null));
    }

    private static final String CLAVE = "Cotizatex2026!";

    private String registro(String correo, String usuario, String cedula) throws Exception {
        return json.writeValueAsString(Map.of(
                "nombres", "Ana", "apellidos", "Pérez", "cedulaIdentidad", cedula,
                "nombreUsuario", usuario, "correo", correo, "contrasena", "Segura123"));
    }

    private String tokenDe(String correo, TipoToken tipo) {
        UUID id = usuarios.findByCorreoIgnoreCase(correo).orElseThrow().getIdUsuario();
        return tokens.findAll().stream()
                .filter(t -> t.getIdUsuario().equals(id) && t.getTipo() == tipo && !t.isUsado())
                .map(TokenVerificacion::getToken).findFirst().orElseThrow();
    }

    private JsonNode login(String correo, String clave, int esperado) throws Exception {
        MvcResult r = mvc.perform(post("/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("correo", correo, "contrasena", clave))))
                .andExpect(status().is(esperado)).andReturn();
        return json.readTree(r.getResponse().getContentAsString());
    }

    @Test
    @DisplayName("Registro → login bloqueado sin verificar → verificación → login con JWT RS256")
    void flujoRegistroVerificacionLogin() throws Exception {
        mvc.perform(post("/registro").contentType(MediaType.APPLICATION_JSON)
                        .content(registro("ana@correo.com", "ana", "1750123455")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.correoVerificado").value(false))
                .andExpect(jsonPath("$.roles[0]").value("CLIENTE"));
        verify(mailSender, atLeastOnce()).send(any(MimeMessage.class));

        JsonNode bloqueado = login("ana@correo.com", "Segura123", 403);
        assertThat(bloqueado.get("mensaje").asText()).contains("verificar");

        String token = tokenDe("ana@correo.com", TipoToken.VERIFICACION);
        mvc.perform(get("/verificar").param("token", token)).andExpect(status().isOk());
        mvc.perform(get("/verificar").param("token", token)).andExpect(status().isGone());

        JsonNode ok = login("ana@correo.com", "Segura123", 200);
        String jwt = ok.get("accessToken").asText();
        assertThat(jwt.split("\\.")).hasSize(3);

        mvc.perform(get("/me").header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correo").value("ana@correo.com"));
    }

    @Test
    @DisplayName("Registro rechaza cédula inválida, duplicados y contraseña débil")
    void registroValidaDatos() throws Exception {
        mvc.perform(post("/registro").contentType(MediaType.APPLICATION_JSON)
                        .content(registro("x@correo.com", "xuser", "1710034066")))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/registro").contentType(MediaType.APPLICATION_JSON)
                        .content(registro("admin@cotizatex.local", "otro", "1722334453")))
                .andExpect(status().isConflict());
        mvc.perform(post("/registro").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nombres", "A", "apellidos", "B",
                                "cedulaIdentidad", "1722334453", "nombreUsuario", "debil",
                                "correo", "debil@correo.com", "contrasena", "corta"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detalles.contrasena").exists());
    }

    @Test
    @DisplayName("Login con usuarios semilla, contraseña incorrecta y JWKS público")
    void loginSemillaYJwks() throws Exception {
        JsonNode admin = login("admin@cotizatex.local", CLAVE, 200);
        assertThat(admin.at("/usuario/roles/0").asText()).isEqualTo("ADMIN");
        login("admin@cotizatex.local", "incorrecta1", 401);

        mvc.perform(get("/.well-known/jwks.json"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.keys[0].kty").value("RSA"))
                .andExpect(jsonPath("$.keys[0].alg").value("RS256"))
                .andExpect(jsonPath("$.keys[0].d").doesNotExist());
    }

    @Test
    @DisplayName("Administrador crea encargado → activa con enlace → login → desactiva → login bloqueado → reactiva")
    void flujoEncargado() throws Exception {
        String admin = login("admin@cotizatex.local", CLAVE, 200).get("accessToken").asText();
        String cliente = login("cliente@cotizatex.local", CLAVE, 200).get("accessToken").asText();
        String cuerpo = json.writeValueAsString(Map.of("nombres", "Luis", "apellidos", "Mora",
                "cedulaIdentidad", "1722334453", "nombreUsuario", "luis", "correo", "luis@cotizatex.local"));

        mvc.perform(post("/encargados").header("Authorization", "Bearer " + cliente)
                .contentType(MediaType.APPLICATION_JSON).content(cuerpo)).andExpect(status().isForbidden());
        mvc.perform(post("/encargados").contentType(MediaType.APPLICATION_JSON).content(cuerpo))
                .andExpect(status().isUnauthorized());

        MvcResult creado = mvc.perform(post("/encargados").header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON).content(cuerpo))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.estadoActivo").value(false)).andReturn();
        String id = json.readTree(creado.getResponse().getContentAsString()).get("idUsuario").asText();

        String token = tokenDe("luis@cotizatex.local", TipoToken.ACTIVACION_ENCARGADO);
        mvc.perform(post("/activar-encargado").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("token", token, "contrasena", "Produccion1"))))
                .andExpect(status().isOk());
        assertThat(login("luis@cotizatex.local", "Produccion1", 200).at("/usuario/roles/0").asText())
                .isEqualTo("PRODUCCION");

        mvc.perform(patch("/encargados/" + id + "/desactivar").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.estadoActivo").value(false));
        login("luis@cotizatex.local", "Produccion1", 403);

        mvc.perform(patch("/encargados/" + id + "/reactivar").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk());
        login("luis@cotizatex.local", "Produccion1", 200);
    }

    @Test
    @DisplayName("Contacto interno requiere clave interna o rol ADMIN")
    void contactoInterno() throws Exception {
        String id = usuarios.findByCorreoIgnoreCase("cliente@cotizatex.local").orElseThrow().getIdUsuario().toString();
        mvc.perform(get("/usuarios/" + id + "/contacto")).andExpect(status().isForbidden());
        mvc.perform(get("/usuarios/" + id + "/contacto").header("X-Internal-Key", "clave-test"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.correo").value("cliente@cotizatex.local"));
    }

    @Test
    @DisplayName("V-04 · Tras 5 intentos fallidos el login responde 429 aunque la contraseña sea correcta")
    void bloqueoPorIntentosFallidos() throws Exception {
        for (int i = 0; i < 5; i++) {
            login("produccion", "incorrecta" + i, 401);
        }
        JsonNode bloqueado = login("produccion", CLAVE, 429);
        assertThat(bloqueado.get("mensaje").asText()).contains("Demasiados intentos");
    }

    @Test
    @DisplayName("V-04 · El reenvío del correo de verificación se limita a 3 cada 15 minutos")
    void limiteReenvioVerificacion() throws Exception {
        String cuerpo = json.writeValueAsString(Map.of("correo", "nadie@correo.com"));
        for (int i = 0; i < 3; i++) {
            mvc.perform(post("/reenviar-verificacion").contentType(MediaType.APPLICATION_JSON).content(cuerpo))
                    .andExpect(status().is2xxSuccessful());
        }
        mvc.perform(post("/reenviar-verificacion").contentType(MediaType.APPLICATION_JSON).content(cuerpo))
                .andExpect(status().isTooManyRequests());
    }
}
