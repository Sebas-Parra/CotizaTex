package ec.edu.espe.cotizatex.auth.web;

import ec.edu.espe.cotizatex.auth.service.EncargadoService;
import ec.edu.espe.cotizatex.auth.web.dto.Dtos.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@Tag(name = "Cuentas de encargado de producción (RF-13)")
public class EncargadoController {
    private final EncargadoService service;

    public EncargadoController(EncargadoService service) { this.service = service; }

    @Operation(summary = "Lista las cuentas de encargado")
    @GetMapping("/encargados")
    @PreAuthorize("hasRole('ADMIN')")
    public List<UsuarioResponse> listar() {
        return service.listar().stream().map(UsuarioResponse::de).toList();
    }

    @Operation(summary = "Crea una cuenta de encargado (inactiva) y envía el enlace de activación")
    @PostMapping("/encargados")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public UsuarioResponse crear(@Valid @RequestBody EncargadoRequest req) {
        return UsuarioResponse.de(service.crear(req));
    }

    @Operation(summary = "Desactiva la cuenta del encargado")
    @PatchMapping("/encargados/{id}/desactivar")
    @PreAuthorize("hasRole('ADMIN')")
    public UsuarioResponse desactivar(@PathVariable UUID id) {
        return UsuarioResponse.de(service.desactivar(id));
    }

    @Operation(summary = "Reactiva la cuenta del encargado")
    @PatchMapping("/encargados/{id}/reactivar")
    @PreAuthorize("hasRole('ADMIN')")
    public UsuarioResponse reactivar(@PathVariable UUID id) {
        return UsuarioResponse.de(service.reactivar(id));
    }

    @Operation(summary = "Reenvía el enlace de activación")
    @PostMapping("/encargados/{id}/reenviar-activacion")
    @PreAuthorize("hasRole('ADMIN')")
    public MensajeResponse reenviar(@PathVariable UUID id) {
        service.reenviarActivacion(id);
        return new MensajeResponse("Enlace de activación reenviado");
    }

    @Operation(summary = "El encargado define su contraseña con el token del correo y su cuenta queda activa")
    @PostMapping("/activar-encargado")
    public MensajeResponse activar(@Valid @RequestBody ActivarEncargadoRequest req) {
        service.activar(req);
        return new MensajeResponse("Cuenta activada. Ya puedes iniciar sesión");
    }
}
