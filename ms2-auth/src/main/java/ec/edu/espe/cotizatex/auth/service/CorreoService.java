package ec.edu.espe.cotizatex.auth.service;

import ec.edu.espe.cotizatex.auth.config.CotizatexProperties;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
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
        String texto = "Hola " + nombre + ",\n\nGracias por registrarte en CotizaTex. Confirma tu correo abriendo este enlace "
                + "(válido por 24 horas):\n\n" + enlace + "\n\nSi no creaste esta cuenta, ignora este mensaje.";
        String html = plantillaHtml(
                "Confirma tu correo electrónico",
                "Hola " + nombre + ",",
                "Gracias por registrarte en CotizaTex. Para activar tu cuenta y empezar a cotizar tus camisetas personalizadas, confirma tu dirección de correo.",
                "Vigencia del enlace",
                "24 horas",
                "Confirmar mi correo",
                enlace,
                "Si no creaste esta cuenta en CotizaTex, puedes ignorar este mensaje."
        );
        enviar(correo, "CotizaTex · Verifica tu correo", texto, html);
    }

    public void enviarActivacionEncargado(String correo, String nombre, String token) {
        String enlace = props.appUrl() + "/activar?token=" + token;
        String texto = "Hola " + nombre + ",\n\nEl administrador de CotizaTex creó tu cuenta de encargado de producción. "
                + "Define tu contraseña desde este enlace (válido por 24 horas):\n\n" + enlace;
        String html = plantillaHtml(
                "Activa tu cuenta de producción",
                "Hola " + nombre + ",",
                "El administrador de CotizaTex creó tu acceso como encargado de producción. Define tu contraseña para ingresar al tablero de taller.",
                "Vigencia del enlace",
                "24 horas",
                "Definir contraseña y activar",
                enlace,
                "Si no esperabas este acceso, comunícate con el administrador del estudio."
        );
        enviar(correo, "CotizaTex · Activa tu cuenta de encargado de producción", texto, html);
    }

    private void enviar(String para, String asunto, String texto, String html) {
        try {
            MimeMessage msg = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(msg, true, "UTF-8");
            helper.setFrom(props.mailFrom());
            helper.setTo(para);
            helper.setSubject(asunto);
            helper.setText(texto, html);
            mailSender.send(msg);
        } catch (MailException | MessagingException e) {
            log.error("No se pudo enviar el correo: {}", e.getMessage());
        }
    }

    private static String escaparHtml(String valor) {
        if (valor == null) return "";
        return valor.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }

    private static String plantillaHtml(
            String titulo,
            String saludo,
            String parrafo,
            String etiquetaDato,
            String valorDato,
            String textoBoton,
            String urlBoton,
            String notaPie
    ) {
        String urlSegura = escaparHtml(urlBoton);
        return "<!DOCTYPE html><html lang=\"es\"><head><meta charset=\"utf-8\">"
                + "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head>"
                + "<body style=\"margin:0;padding:24px 12px;background:#EEE6E3;font-family:Segoe UI,Arial,sans-serif;\">"
                + "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" "
                + "style=\"max-width:580px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #DFD3CE;\">"
                + "<tr><td style=\"background:#271A16;padding:22px 28px;\">"
                + "<span style=\"display:inline-block;background:#DEBB96;color:#271A16;font-size:11px;font-weight:700;"
                + "letter-spacing:0.06em;text-transform:uppercase;padding:4px 10px;border-radius:999px;\">CotizaTex · Estudio textil</span>"
                + "<h1 style=\"margin:12px 0 0;color:#EEE6E3;font-size:20px;font-weight:700;\">" + escaparHtml(titulo) + "</h1>"
                + "</td></tr>"
                + "<tr><td style=\"padding:28px;\">"
                + "<p style=\"margin:0 0 14px;color:#271A16;font-size:15px;font-weight:700;\">" + escaparHtml(saludo) + "</p>"
                + "<p style=\"margin:0 0 12px;color:#473832;font-size:14px;line-height:1.6;\">" + escaparHtml(parrafo) + "</p>"
                + "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" "
                + "style=\"margin:18px 0;background:#FAF7F5;border:1px solid #E8DDD8;border-radius:12px;border-collapse:separate;\">"
                + "<tr><td style=\"padding:10px 14px;color:#6E5A53;font-size:13px;\">" + escaparHtml(etiquetaDato) + "</td>"
                + "<td style=\"padding:10px 14px;color:#271A16;font-size:14px;font-weight:700;text-align:right;\">" + escaparHtml(valorDato) + "</td></tr>"
                + "</table>"
                + "<table role=\"presentation\" cellspacing=\"0\" cellpadding=\"0\" style=\"margin:22px 0 18px;\"><tr>"
                + "<td style=\"background:#271A16;border-radius:10px;\">"
                + "<a href=\"" + urlSegura + "\" style=\"display:inline-block;padding:12px 22px;color:#EEE6E3;text-decoration:none;font-size:14px;font-weight:700;\">"
                + escaparHtml(textoBoton) + "</a></td></tr></table>"
                + "<p style=\"margin:0;color:#7B6861;font-size:12px;line-height:1.5;\">" + escaparHtml(notaPie) + "</p>"
                + "</td></tr></table></body></html>";
    }
}
