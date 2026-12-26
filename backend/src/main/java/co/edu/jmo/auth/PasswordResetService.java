
package co.edu.jmo.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PasswordResetService {

    private final JdbcTemplate jdbc;
    private final EmailService emailService;
    private final PasswordEncoder passwordEncoder;

    private final SecureRandom secureRandom = new SecureRandom();

    public PasswordResetService(
            JdbcTemplate jdbc,
            EmailService emailService,
            PasswordEncoder passwordEncoder) {

        this.jdbc = jdbc;
        this.emailService = emailService;
        this.passwordEncoder = passwordEncoder;
    }

    // Solicitar recuperación de contraseña
    @Transactional
    public void requestPasswordReset(String documento) {

        var users = jdbc.query("""
            SELECT id, email, first_name, last_name
            FROM users
            WHERE login = ?
              AND is_active = TRUE
              AND email IS NOT NULL
              AND TRIM(email) <> ''
            """,
            (rs, row) -> new UserData(
                rs.getLong("id"),
                rs.getString("email"),
                rs.getString("first_name"),
                rs.getString("last_name")
            ),
            documento.trim()
        );

        // Si no existe el usuario o no tiene correo,
        // finalizamos sin revelar información.
        if (users.isEmpty()) {
            return;
        }

        UserData user = users.get(0);

        // Generar token aleatorio de 256 bits.
        byte[] randomBytes = new byte[32];
        secureRandom.nextBytes(randomBytes);

        String token = Base64.getUrlEncoder()
                .withoutPadding()
                .encodeToString(randomBytes);

        String tokenHash = hashToken(token);

        // Invalidar solicitudes anteriores.
        jdbc.update("""
            UPDATE password_reset_tokens
            SET used = TRUE
            WHERE user_id = ?
              AND used = FALSE
            """,
            user.id()
        );

        // Guardar únicamente el hash.
        jdbc.update("""
            INSERT INTO password_reset_tokens
                (user_id, token_hash, expires_at)
            VALUES
                (?, ?, DATE_ADD(CURRENT_TIMESTAMP(3),
                                INTERVAL 15 MINUTE))
            """,
            user.id(),
            tokenHash
        );

        // Enviar correo.
        emailService.sendPasswordResetEmail(
            user.email(),
            user.firstName() + " " + user.lastName(),
            token
        );
    }

    // Validar token
    public boolean validateToken(String token) {

        if (token == null || token.isBlank()) {
            return false;
        }

        String tokenHash = hashToken(token);

        Integer count = jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM password_reset_tokens
            WHERE token_hash = ?
              AND used = FALSE
              AND expires_at > CURRENT_TIMESTAMP(3)
            """,
            Integer.class,
            tokenHash
        );

        return count != null && count > 0;
    }

    // Restablecer contraseña
    @Transactional
    public void resetPassword(String token, String newPassword) {

        if (token == null || token.isBlank()) {
            throw new IllegalArgumentException("Token inválido.");
        }

        String tokenHash = hashToken(token);

        // Bloquear el registro durante la operación
        // para impedir que se utilice simultáneamente.
        var tokens = jdbc.query("""
            SELECT id, user_id
            FROM password_reset_tokens
            WHERE token_hash = ?
              AND used = FALSE
              AND expires_at > CURRENT_TIMESTAMP(3)
            FOR UPDATE
            """,
            (rs, row) -> new TokenData(
                rs.getLong("id"),
                rs.getLong("user_id")
            ),
            tokenHash
        );

        if (tokens.isEmpty()) {
            throw new IllegalArgumentException(
                "El enlace es inválido o ha vencido."
            );
        }

        TokenData resetToken = tokens.get(0);

        String encodedPassword = passwordEncoder.encode(newPassword);

        int updated = jdbc.update("""
            UPDATE users
            SET password_hash = ?
            WHERE id = ?
              AND is_active = TRUE
            """,
            encodedPassword,
            resetToken.userId()
        );

        if (updated != 1) {
            throw new IllegalArgumentException(
                "No fue posible actualizar la contraseña."
            );
        }

        // Marcar como utilizado.
        jdbc.update("""
            UPDATE password_reset_tokens
            SET used = TRUE
            WHERE id = ?
            """,
            resetToken.id()
        );
    }

    // SHA-256 para almacenar el hash del token.
    private String hashToken(String token) {

        try {
            MessageDigest digest =
                MessageDigest.getInstance("SHA-256");

            byte[] hash = digest.digest(
                token.getBytes(StandardCharsets.UTF_8)
            );

            return HexFormat.of().formatHex(hash);

        } catch (Exception e) {
            throw new IllegalStateException(
                "Error al procesar el token.", e
            );
        }
    }

    private record UserData(
        long id,
        String email,
        String firstName,
        String lastName
    ) {}

    private record TokenData(
        long id,
        long userId
    ) {}
}
