
package co.edu.jmo.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class EmailService {

    private final JavaMailSender mailSender;

    @Value("${spring.mail.username:}")
    private String sender;

    @Value("${app.frontend-url}")
    private String frontendUrl;

    public EmailService(JavaMailSender mailSender) {
        this.mailSender = mailSender;
    }

    public void sendPasswordResetEmail(
            String email,
            String nombre,
            String token) {

        String link = frontendUrl
                + "/nueva-contrasena?token=" + token;

        SimpleMailMessage message = new SimpleMailMessage();

        message.setFrom(sender);
        message.setTo(email);
        message.setSubject(
                "Recuperación de contraseña - Colegio José María Obando"
        );

        message.setText(
                "Hola " + nombre + ",\n\n"
                + "Hemos recibido una solicitud para restablecer "
                + "la contraseña de tu cuenta.\n\n"
                + "Para establecer una nueva contraseña, ingresa "
                + "al siguiente enlace:\n\n"
                + link + "\n\n"
                + "Este enlace tiene una vigencia de 15 minutos "
                + "y solo puede utilizarse una vez.\n\n"
                + "Si no solicitaste este cambio, ignora este mensaje.\n\n"
                + "Colegio José María Obando"
        );

        mailSender.send(message);
    }
}
