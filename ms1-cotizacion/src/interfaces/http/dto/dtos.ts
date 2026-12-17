import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDecimal,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ESTADOS_PRODUCCION, MEDIOS_PAGO, TIPOS_PAGO } from '../../../domain/pedido';

export class LineaPedidoDto {
  @ApiProperty({ example: 1 }) @IsInt() @Min(1) idPrenda: number;
  @ApiProperty({ example: 'Blanco' }) @IsString() @IsNotEmpty() @MaxLength(30) color: string;
  @ApiProperty({ example: 'M' }) @IsString() @IsNotEmpty() @MaxLength(5) talla: string;
  @ApiProperty({ example: 25, description: 'Entero ≥ 1' })
  @IsInt({ message: 'La cantidad debe ser un número entero' })
  @Min(1, { message: 'La cantidad debe ser mayor o igual a 1' })
  @Max(10000)
  cantidad: number;
  @ApiProperty({ example: [1, 2], type: [Number] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsInt({ each: true })
  zonas: number[];
}

export class PedidoDto {
  @ApiProperty({ type: [LineaPedidoDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => LineaPedidoDto)
  detalles: LineaPedidoDto[];
}

const MONTO = { decimal_digits: '0,2', force_decimal: false } as const;
const montoATexto = ({ value }: { value: unknown }) => (typeof value === 'number' ? String(value) : value);

export class PagoDto {
  @ApiProperty({ enum: TIPOS_PAGO }) @IsIn(TIPOS_PAGO) tipo: 'ANTICIPO' | 'SALDO';
  @ApiProperty({ example: '109.25', description: 'Monto en dólares, máximo 2 decimales' })
  @Transform(montoATexto)
  @IsDecimal(MONTO, { message: 'El monto debe ser un número positivo con máximo 2 decimales' })
  monto: string;
  @ApiProperty({ enum: MEDIOS_PAGO }) @IsIn(MEDIOS_PAGO) medio: 'TRANSFERENCIA' | 'EFECTIVO';
}

export class CambioEstadoDto {
  @ApiProperty({ enum: ESTADOS_PRODUCCION, example: 'En producción' })
  @IsIn(ESTADOS_PRODUCCION)
  estado: string;
}

export class PrendaDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) nombrePrenda: string;
  @ApiProperty({ example: '6.50' }) @Transform(montoATexto) @IsDecimal(MONTO) precioBase: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() estado?: boolean;
}

export class PrendaParcialDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(100) nombrePrenda?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(montoATexto) @IsDecimal(MONTO) precioBase?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() estado?: boolean;
}

export class ZonaDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(50) nombreZona: string;
  @ApiProperty({ example: '1.50' }) @Transform(montoATexto) @IsDecimal(MONTO) recargoPrecio: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() estado?: boolean;
}

export class ZonaParcialDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(50) nombreZona?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(montoATexto) @IsDecimal(MONTO) recargoPrecio?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() estado?: boolean;
}

export class EscalaDto {
  @ApiProperty() @IsInt() @Min(1) cantidadMinima: number;
  @ApiProperty() @IsInt() @Min(1) cantidadMaxima: number;
  @ApiProperty({ example: 5 }) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) porcentaje: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() estado?: boolean;
}

export class EscalaParcialDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) cantidadMinima?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) cantidadMaxima?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) porcentaje?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() estado?: boolean;
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
export class ReporteQueryDto {
  @ApiProperty({ example: '2026-12-01' }) @Matches(FECHA, { message: 'Formato AAAA-MM-DD' }) desde: string;
  @ApiProperty({ example: '2026-12-31' }) @Matches(FECHA, { message: 'Formato AAAA-MM-DD' }) hasta: string;
}

export class AuditoriaQueryDto {
  @ApiPropertyOptional({ example: 'PAGO_REGISTRADO' })
  @IsOptional()
  @Matches(/^[A-Z_]{3,40}$/, { message: 'Acción inválida' })
  accion?: string;

  @ApiPropertyOptional({ description: 'Id del pedido, prenda, zona o escala' })
  @IsOptional()
  @Matches(/^[0-9a-fA-F-]{1,40}$/, { message: 'Id inválido' })
  idRecurso?: string;

  @ApiPropertyOptional({ default: 50, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limite?: number;
}

export class TransferenciaQrDto {
  @ApiProperty({ example: '16.45', description: 'Monto de la transferencia en dólares, máximo 2 decimales' })
  @Transform(montoATexto)
  @IsDecimal(MONTO, { message: 'El monto debe ser un número positivo con máximo 2 decimales' })
  monto: string;

  @ApiPropertyOptional({ example: 'DEUNA-8A21C0' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  referencia?: string;
}

export class ConfiguracionPagoDto {
  @ApiProperty({ example: 'Deuna · Banco Pichincha' }) @IsString() @IsNotEmpty() @MaxLength(80) banco: string;
  @ApiProperty({ example: 'CotizaTex Ecuador' }) @IsString() @IsNotEmpty() @MaxLength(120) titular: string;
  @ApiProperty({ example: '0999999999' }) @IsString() @IsNotEmpty() @MaxLength(50) numeroCuenta: string;
  @ApiProperty({ example: 'Cuenta Deuna / Ahorros' }) @IsString() @IsNotEmpty() @MaxLength(40) tipoCuenta: string;
  @ApiPropertyOptional({ example: 'https://cotizatex.ejemplo.ec' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  urlBaseQr?: string;
}
