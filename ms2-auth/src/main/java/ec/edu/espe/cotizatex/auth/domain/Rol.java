package ec.edu.espe.cotizatex.auth.domain;

import jakarta.persistence.*;

@Entity
@Table(name = "rol")
public class Rol {
    public static final String CLIENTE = "CLIENTE";
    public static final String ADMIN = "ADMIN";
    public static final String PRODUCCION = "PRODUCCION";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id_rol")
    private Integer idRol;

    @Column(name = "nombre_rol", nullable = false, unique = true, length = 20)
    private String nombreRol;

    @Column(length = 200)
    private String descripcion;

    protected Rol() {}

    public Rol(String nombreRol, String descripcion) {
        this.nombreRol = nombreRol;
        this.descripcion = descripcion;
    }

    public Integer getIdRol() { return idRol; }
    public String getNombreRol() { return nombreRol; }
    public String getDescripcion() { return descripcion; }
}
