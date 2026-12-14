import { AccesoDenegadoError, NoEncontradoError } from '../../domain/errores';
import { Pedido } from '../../domain/pedido';
import { PedidoRepositorio, ROLES, UsuarioActual } from '../ports';

export function esPersonal(usuario: UsuarioActual): boolean {
  return usuario.roles.includes(ROLES.ADMIN) || usuario.roles.includes(ROLES.PRODUCCION);
}

export async function cargarPedido(repo: PedidoRepositorio, idPedido: string): Promise<Pedido> {
  const pedido = await repo.obtenerPorId(idPedido);
  if (!pedido) throw new NoEncontradoError('Pedido no encontrado');
  return pedido;
}

/** El cliente solo accede a sus propios pedidos; administrador y producción, a todos. */
export function verificarLectura(pedido: Pedido, usuario: UsuarioActual): void {
  if (!pedido.esDe(usuario.id) && !esPersonal(usuario)) {
    throw new AccesoDenegadoError('No tienes acceso a este pedido');
  }
}

/** Acciones que solo puede hacer el cliente dueño del pedido (editar, aceptar, rechazar...). */
export function verificarDueno(pedido: Pedido, usuario: UsuarioActual): void {
  if (!pedido.esDe(usuario.id)) {
    throw new AccesoDenegadoError('Solo el cliente dueño del pedido puede realizar esta acción');
  }
}
