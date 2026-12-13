export const STOREY_HEIGHT = 3.0;

export function surfaceCellKey(surfaceId, x, y) {
  return `${surfaceId}:${x},${y}`;
}

export class SurfaceRegistry {
  constructor(tileSize = 2.0) {
    this.tileSize = tileSize;
    this.surfaces = new Map(); // surfaceId -> NavigationSurface
    this.xzIndex = new Map(); // "x,y" -> NavigationSurface[]
    this.connectors = [];
    this.connectorsByCell = new Map(); // "surfaceId:x,y" -> Array<edge>
    this._baseGrid = null;
  }

  clear() {
    this.surfaces.clear();
    this.xzIndex.clear();
    this.connectors.length = 0;
    this.connectorsByCell.clear();
    this._baseGrid = null;
  }

  attachBaseGrid(cells, width, height, surface) {
    this._baseGrid = {
      cells,
      width,
      height,
      surface,
      onlyBaseList: [surface]
    };
  }

  registerSurface({
    id,
    roomId = -1,
    elevation = 0,
    worldY = elevation * STOREY_HEIGHT,
    bounds = { x: 0, y: 0, w: 0, h: 0 },
    surfaceType = 'floor',
    mesh = null,
    material = null
  }) {
    const surface = {
      id,
      roomId,
      elevation,
      worldY,
      bounds,
      surfaceType,
      cells: new Map(),
      mesh,
      material
    };
    this.surfaces.set(id, surface);
    return surface;
  }

  setSurfaceCell(surfaceId, x, y, cell) {
    const surface = this.surfaces.get(surfaceId);
    if (!surface) return null;
    cell.surfaceId = surfaceId;
    cell.elevation = cell.elevation ?? surface.elevation;
    cell.worldY = cell.worldY ?? surface.worldY;
    if (this._baseGrid && surfaceId === this._baseGrid.surface.id) {
      return cell;
    }
    const k = `${x},${y}`;
    surface.cells.set(k, cell);

    let list = this.xzIndex.get(k);
    if (!list) {
      list = [];
      this.xzIndex.set(k, list);
    }
    if (!list.includes(surface)) {
      list.push(surface);
      list.sort((a, b) => a.worldY - b.worldY);
    }
    return cell;
  }

  getSurface(surfaceId) {
    return this.surfaces.get(surfaceId) || null;
  }

  getCell(x, y, surfaceId) {
    if (this._baseGrid && surfaceId === this._baseGrid.surface.id) {
      return this._baseGrid.cells[x]?.[y] || null;
    }
    const surface = this.surfaces.get(surfaceId);
    if (!surface) return null;
    return surface.cells.get(`${x},${y}`) || null;
  }

  getSurfacesAtXZ(x, y) {
    const extra = this.xzIndex.get(`${x},${y}`);
    if (this._baseGrid && x >= 0 && x < this._baseGrid.width && y >= 0 && y < this._baseGrid.height) {
      if (!extra || extra.length === 0) return this._baseGrid.onlyBaseList;
      return [this._baseGrid.surface, ...extra];
    }
    return extra || [];
  }

  resolveSurfaceAtWorld(worldPos, preferredSurfaceId = null) {
    const x = Math.floor(worldPos.x / this.tileSize);
    const y = Math.floor(worldPos.z / this.tileSize);
    const list = this.getSurfacesAtXZ(x, y);
    if (list.length === 0) return null;
    if (list.length === 1) return list[0];

    const footY = worldPos.y - 0.9;
    if (preferredSurfaceId) {
      const pref = list.find((s) => s.id === preferredSurfaceId);
      if (pref && Math.abs(pref.worldY - footY) < 1.65) return pref;
    }

    let best = list[0];
    let bestDiff = Math.abs(list[0].worldY - footY);
    for (let i = 1; i < list.length; i++) {
      const d = Math.abs(list[i].worldY - footY);
      if (d < bestDiff) {
        bestDiff = d;
        best = list[i];
      }
    }
    return best;
  }

  registerConnector({
    id,
    type = 'stair',
    fromSurfaceId,
    toSurfaceId,
    fromCell,
    toCell,
    bidirectional = true,
    cost = 1
  }) {
    const conn = { id, type, fromSurfaceId, toSurfaceId, fromCell, toCell, bidirectional, cost };
    this.connectors.push(conn);

    const addEdge = (fSurf, fCell, tSurf, tCell) => {
      const k = surfaceCellKey(fSurf, fCell.x, fCell.y);
      let arr = this.connectorsByCell.get(k);
      if (!arr) {
        arr = [];
        this.connectorsByCell.set(k, arr);
      }
      arr.push({
        type,
        toSurfaceId: tSurf,
        toCell: { x: tCell.x, y: tCell.y },
        cost
      });
    };

    addEdge(fromSurfaceId, fromCell, toSurfaceId, toCell);
    if (bidirectional) {
      addEdge(toSurfaceId, toCell, fromSurfaceId, fromCell);
    }
    return conn;
  }

  getConnectorsFrom(x, y, surfaceId) {
    return this.connectorsByCell.get(surfaceCellKey(surfaceId, x, y)) || [];
  }
}
