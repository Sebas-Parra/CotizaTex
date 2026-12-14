package ec.edu.espe.cotizatex.auth.security;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.KeyUse;
import com.nimbusds.jose.jwk.RSAKey;
import ec.edu.espe.cotizatex.auth.config.CotizatexProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.*;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;

/**
 * Carga el par de claves RSA desde el directorio configurado o lo genera la primera vez.
 * La clave privada nunca sale de MS2; la pública se publica como JWKS.
 */
@Component
public class RsaKeyProvider {
    private static final Logger log = LoggerFactory.getLogger(RsaKeyProvider.class);
    private final RSAKey rsaKey;

    public RsaKeyProvider(CotizatexProperties props) {
        this.rsaKey = cargarOGenerar(Path.of(props.jwt().keysDir()));
    }

    public RSAKey getRsaKey() { return rsaKey; }

    public JWKSet jwksPublico() { return new JWKSet(rsaKey.toPublicJWK()); }

    private static RSAKey cargarOGenerar(Path dir) {
        try {
            Path priv = dir.resolve("private.pem");
            Path pub = dir.resolve("public.pem");
            KeyPair par;
            if (Files.exists(priv) && Files.exists(pub)) {
                KeyFactory kf = KeyFactory.getInstance("RSA");
                PrivateKey privateKey = kf.generatePrivate(new PKCS8EncodedKeySpec(leerPem(priv)));
                PublicKey publicKey = kf.generatePublic(new X509EncodedKeySpec(leerPem(pub)));
                par = new KeyPair(publicKey, privateKey);
                log.info("Claves RSA cargadas desde {}", dir);
            } else {
                KeyPairGenerator gen = KeyPairGenerator.getInstance("RSA");
                gen.initialize(2048);
                par = gen.generateKeyPair();
                Files.createDirectories(dir);
                escribirPem(priv, "PRIVATE KEY", par.getPrivate().getEncoded());
                escribirPem(pub, "PUBLIC KEY", par.getPublic().getEncoded());
                log.info("Claves RSA generadas en {}", dir);
            }
            RSAKey sinKid = new RSAKey.Builder((RSAPublicKey) par.getPublic()).build();
            return new RSAKey.Builder((RSAPublicKey) par.getPublic())
                    .privateKey((RSAPrivateKey) par.getPrivate())
                    .keyUse(KeyUse.SIGNATURE)
                    .algorithm(JWSAlgorithm.RS256)
                    .keyID(sinKid.computeThumbprint().toString())
                    .build();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        } catch (GeneralSecurityException | JOSEException e) {
            throw new IllegalStateException("No se pudieron preparar las claves RSA", e);
        }
    }

    private static byte[] leerPem(Path ruta) throws IOException {
        String contenido = Files.readString(ruta, StandardCharsets.US_ASCII)
                .replaceAll("-----[A-Z ]+-----", "")
                .replaceAll("\\s", "");
        return Base64.getDecoder().decode(contenido);
    }

    private static void escribirPem(Path ruta, String tipo, byte[] der) throws IOException {
        String b64 = Base64.getMimeEncoder(64, "\n".getBytes(StandardCharsets.US_ASCII)).encodeToString(der);
        Files.writeString(ruta, "-----BEGIN " + tipo + "-----\n" + b64 + "\n-----END " + tipo + "-----\n");
    }
}
