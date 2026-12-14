import { esEstadoValido, NombreEstado } from '../../domain/estado-pedido';
import { ValidacionError } from '../../domain/errores';
import { Pedido } from '../../domain/pedido';
import { PedidoRepositorio, UsuarioActual } from '../ports';
import { cargarPedido, verificarLectura } from './comun';

/** RF-11 y consultas del personal. */
export class ConsultarPedidos {
  constructor(private readonly pedidos: PedidoRepositorio) {}

  async obtener(usuario: UsuarioActual, idPedido: string): Promise<Pedido> {
    const pedido = await cargarPedido(this.pedidos, idPedido);
    verificarLectura(pedido, usuario);
    return pedido;
  }

  listarMios(usuario: UsuarioActual): Promise<Pedido[]> {
    return this.pedidos.listar({ idCliente: usuario.id });
  }

  listar(estados: string[] = []): Promise<Pedido[]> {
    const invalidos = estados.filter((e) => !esEstadoValido(e));
    if (invalidos.length > 0) {
      throw new ValidacionError(`Estados desconocidos: ${invalidos.join(', ')}`);
    }
    return this.pedidos.listar({ estados: estados as NombreEstado[] });
  }
}
