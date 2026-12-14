package ec.edu.espe.cotizatex.auth.service;

import ec.edu.espe.cotizatex.auth.config.CotizatexProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class CorreoService {
    private static final Logger log = LoggerFactory.getLogger(CorreoService.class);
    private final JavaMailSender mailSender;
    private final CotizatexProperties props;

    public CorreoService(JavaMailSender mailSender, CotizatexProperties props) {
        this.mailSender = mailSender;
        this.props = props;
    }

    public void enviarVerificacion(String correo, String nombre, String token) {
        String enlace = props.appUrl() + "/verificar?token=" + token;
        enviar(correo, "CotizaTex · Verifica tu correo",
                "Hola " + nombre + ",\n\nGracias por registrarte en CotizaTex. Confirma tu correo abriendo este enlace "
                        + "(válido por 24 horas):\n\n" + enlace + "\n\nSi no creaste esta cuenta, ignora este mensaje.");
    }

    public void enviarActivacionEncargado(String correo, String nombre, String token) {
        String enlace = props.appUrl() + "/activar?token=" + token;
        enviar(correo, "CotizaTex · Activa tu cuenta de encargado de producción",
                "Hola " + nombre + ",\n\nEl administrador de CotizaTex creó tu cuenta de encargado de producción. "
                        + "Define tu contraseña desde este enlace (válido por 24 horas):\n\n" + enlace);
    }

    private void enviar(String para, String asunto, String cuerpo) {
        SimpleMailMessage msg = new SimpleMailMessage();
        msg.setFrom(props.mailFrom());
        msg.setTo(para);
        msg.setSubject(asunto);
        msg.setText(cuerpo);
        try {
            mailSender.send(msg);
        } catch (MailException e) {
            // El registro no debe fallar si el SMTP está caído: el usuario puede pedir reenvío.
            log.error("No se pudo enviar el correo a {}: {}", para, e.getMessage());
        }
    }
}
