import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ROLES, UsuarioActual } from '../../../application/ports';
import { GestionarCatalogo } from '../../../application/use-cases/gestionar-catalogo.use-case';
import { dinero } from '../../../domain/dinero';
import { EscalaDto, EscalaParcialDto, PrendaDto, PrendaParcialDto, ZonaDto, ZonaParcialDto } from '../dto/dtos';
import { Auditar } from '../auditoria.interceptor';
import { Roles, Usuario } from '../guards/auth';
import { escalaJson, prendaJson, zonaJson } from '../presentadores';

const opcionalDinero = (v?: string | number) => (v === undefined ? undefined : dinero(v));

@ApiTags('Catálogo y tarifas (RF-02)')
@ApiBearerAuth()
@Controller()
export class CatalogoController {
  constructor(private readonly uc: GestionarCatalogo) {}

  @Get('catalogo')
  @ApiQuery({ name: 'todos', required: false, description: 'ADMIN: incluir elementos desactivados' })
  @ApiOperation({ summary: 'Prendas, zonas y escalas (activas por defecto)' })
  async catalogo(@Usuario() u: UsuarioActual, @Query('todos') todos?: string) {
    const c = await this.uc.catalogoParaUsuario(u.roles, todos);
    return { prendas: c.prendas.map(prendaJson), zonas: c.zonas.map(zonaJson), escalas: c.escalas.map(escalaJson) };
  }

  @Post('prendas')
  @Roles(ROLES.ADMIN)
  @Auditar('PRENDA_CREADA', 'prenda')
  async crearPrenda(@Body() d: PrendaDto) {
    return prendaJson(
      await this.uc.crearPrenda({
        nombrePrenda: d.nombrePrenda,
        precioBase: dinero(d.precioBase),
        estado: d.estado ?? true,
      }),
    );
  }

  @Patch('prendas/:id')
  @Roles(ROLES.ADMIN)
  @Auditar('PRENDA_EDITADA', 'prenda')
  @ApiOperation({ summary: 'Edita la prenda; { "estado": false } la desactiva' })
  async editarPrenda(@Param('id', ParseIntPipe) id: number, @Body() d: PrendaParcialDto) {
    return prendaJson(
      await this.uc.actualizarPrenda(id, {
        nombrePrenda: d.nombrePrenda,
        precioBase: opcionalDinero(d.precioBase),
        estado: d.estado,
      }),
    );
  }

  @Post('zonas')
  @Roles(ROLES.ADMIN)
  @Auditar('ZONA_CREADA', 'zona')
  async crearZona(@Body() d: ZonaDto) {
    return zonaJson(
      await this.uc.crearZona({
        nombreZona: d.nombreZona,
        recargoPrecio: dinero(d.recargoPrecio),
        estado: d.estado ?? true,
      }),
    );
  }

  @Patch('zonas/:id')
  @Roles(ROLES.ADMIN)
  @Auditar('ZONA_EDITADA', 'zona')
  @ApiOperation({ summary: 'Edita la zona; { "estado": false } la desactiva' })
  async editarZona(@Param('id', ParseIntPipe) id: number, @Body() d: ZonaParcialDto) {
    return zonaJson(
      await this.uc.actualizarZona(id, {
        nombreZona: d.nombreZona,
        recargoPrecio: opcionalDinero(d.recargoPrecio),
        estado: d.estado,
      }),
    );
  }

  @Post('escalas')
  @Roles(ROLES.ADMIN)
  @Auditar('ESCALA_CREADA', 'escala')
  async crearEscala(@Body() d: EscalaDto) {
    return escalaJson(
      await this.uc.crearEscala({
        cantidadMinima: d.cantidadMinima,
        cantidadMaxima: d.cantidadMaxima,
        porcentaje: dinero(d.porcentaje),
        estado: d.estado ?? true,
      }),
    );
  }

  @Patch('escalas/:id')
  @Roles(ROLES.ADMIN)
  @Auditar('ESCALA_EDITADA', 'escala')
  @ApiOperation({ summary: 'Edita la escala; { "estado": false } la desactiva' })
  async editarEscala(@Param('id', ParseIntPipe) id: number, @Body() d: EscalaParcialDto) {
    return escalaJson(
      await this.uc.actualizarEscala(id, {
        cantidadMinima: d.cantidadMinima,
        cantidadMaxima: d.cantidadMaxima,
        porcentaje: opcionalDinero(d.porcentaje),
        estado: d.estado,
      }),
    );
  }

  @Delete('prendas/:id')
  @HttpCode(204)
  @Roles(ROLES.ADMIN)
  @Auditar('PRENDA_ELIMINADA', 'prenda')
  @ApiOperation({ summary: 'Elimina la prenda si está desactivada y sin pedidos' })
  async eliminarPrenda(@Param('id', ParseIntPipe) id: number) {
    await this.uc.eliminarPrenda(id);
  }

  @Delete('zonas/:id')
  @HttpCode(204)
  @Roles(ROLES.ADMIN)
  @Auditar('ZONA_ELIMINADA', 'zona')
  @ApiOperation({ summary: 'Elimina la zona si está desactivada y sin pedidos' })
  async eliminarZona(@Param('id', ParseIntPipe) id: number) {
    await this.uc.eliminarZona(id);
  }

  @Delete('escalas/:id')
  @HttpCode(204)
  @Roles(ROLES.ADMIN)
  @Auditar('ESCALA_ELIMINADA', 'escala')
  @ApiOperation({ summary: 'Elimina la escala si está desactivada' })
  async eliminarEscala(@Param('id', ParseIntPipe) id: number) {
    await this.uc.eliminarEscala(id);
  }
}
