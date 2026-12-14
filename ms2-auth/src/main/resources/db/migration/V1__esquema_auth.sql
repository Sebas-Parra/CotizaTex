-- Esquema del Microservicio 2 (auth). Nombres según el diagrama E-R del proyecto.
CREATE TABLE persona (
  id_persona        uuid PRIMARY KEY,
  nombres           varchar(100) NOT NULL,
  apellidos         varchar(100) NOT NULL,
  cedula_identidad  varchar(10)  NOT NULL UNIQUE,
  telefono          varchar(20),
  direccion         varchar(200),
  fecha_registro    timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE usuario (
  id_usuario         uuid PRIMARY KEY,
  id_persona         uuid NOT NULL UNIQUE REFERENCES persona(id_persona),
  nombre_usuario     varchar(50)  NOT NULL UNIQUE,
  correo             varchar(150) NOT NULL UNIQUE,
  contrasena_hash    varchar(100) NOT NULL,
  estado_activo      boolean NOT NULL DEFAULT true,
  correo_verificado  boolean NOT NULL DEFAULT false   -- (nuevo)
);

CREATE TABLE rol (
  id_rol      serial PRIMARY KEY,
  nombre_rol  varchar(20) NOT NULL UNIQUE,
  descripcion varchar(200)
);

CREATE TABLE usuario_rol (
  id_usuario        uuid    NOT NULL REFERENCES usuario(id_usuario),
  id_rol            integer NOT NULL REFERENCES rol(id_rol),
  fecha_asignacion  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id_usuario, id_rol)
);

-- (nuevo) tokens de un solo uso para verificar correo y activar cuentas de encargado
CREATE TABLE token_verificacion (
  id          uuid PRIMARY KEY,
  id_usuario  uuid NOT NULL REFERENCES usuario(id_usuario),
  token       varchar(100) NOT NULL UNIQUE,
  tipo        varchar(30)  NOT NULL CHECK (tipo IN ('VERIFICACION','ACTIVACION_ENCARGADO')),
  expira_en   timestamptz  NOT NULL,
  usado       boolean NOT NULL DEFAULT false
);
CREATE INDEX idx_token_usuario ON token_verificacion(id_usuario);
