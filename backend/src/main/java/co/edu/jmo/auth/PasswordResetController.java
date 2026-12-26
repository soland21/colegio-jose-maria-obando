
package co.edu.jmo.auth;

import java.util.Map;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class PasswordResetController {

    private final PasswordResetService resetService;

    public PasswordResetController(
            PasswordResetService resetService) {
        this.resetService = resetService;
    }

    public record ForgotPasswordRequest(
        @NotBlank String documento
    ) {}

    public record ValidateTokenRequest(
        @NotBlank String token
    ) {}

    public record ResetPasswordRequest(
        @NotBlank String token,
        @NotBlank
        @Size(min = 10, max = 64)
        String newPassword
    ) {}

    // Solicitar recuperación
    @PostMapping("/forgot-password")
    public ResponseEntity<Map<String, String>> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request) {

        resetService.requestPasswordReset(
            request.documento()
        );

        return ResponseEntity.ok(Map.of(
            "message",
            "Si los datos corresponden a una cuenta registrada, "
            + "recibirás instrucciones en tu correo."
        ));
    }

    // Validar token
    @PostMapping("/validate-reset-token")
    public ResponseEntity<Map<String, Boolean>> validateToken(
            @Valid @RequestBody ValidateTokenRequest request) {

        boolean valid = resetService.validateToken(
            request.token()
        );

        return ResponseEntity.ok(
            Map.of("valid", valid)
        );
    }

    // Cambiar contraseña
    @PostMapping("/reset-password")
    public ResponseEntity<Map<String, String>> resetPassword(
            @Valid @RequestBody ResetPasswordRequest request) {

        resetService.resetPassword(
            request.token(),
            request.newPassword()
        );

        return ResponseEntity.ok(Map.of(
            "message",
            "Tu contraseña ha sido actualizada correctamente."
        ));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleInvalidToken(
            IllegalArgumentException exception) {

        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
            .body(Map.of(
                "message",
                exception.getMessage()
            ));
    }
}
