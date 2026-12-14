package ec.edu.espe.cotizatex.auth.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "persona")
public class Persona {
    @Id
    @Column(name = "id_persona")
    private UUID idPersona;

    @Column(nullable = false, length = 100)
    private String nombres;

    @Column(nullable = false, length = 100)
    private String apellidos;

    @Column(name = "cedula_identidad", nullable = false, unique = true, length = 10)
    private String cedulaIdentidad;

    @Column(length = 20)
    private String telefono;

    @Column(length = 200)
    private String direccion;

    @Column(name = "fecha_registro", nullable = false)
    private Instant fechaRegistro;

    protected Persona() {}

    public Persona(String nombres, String apellidos, String cedulaIdentidad, String telefono, String direccion) {
        this.idPersona = UUID.randomUUID();
        this.nombres = nombres;
        this.apellidos = apellidos;
        this.cedulaIdentidad = cedulaIdentidad;
        this.telefono = telefono;
        this.direccion = direccion;
        this.fechaRegistro = Instant.now();
    }

    public UUID getIdPersona() { return idPersona; }
    public String getNombres() { return nombres; }
    public String getApellidos() { return apellidos; }
    public String getCedulaIdentidad() { return cedulaIdentidad; }
    public String getTelefono() { return telefono; }
    public String getDireccion() { return direccion; }
    public Instant getFechaRegistro() { return fechaRegistro; }
    public String nombreCompleto() { return nombres + " " + apellidos; }
}
