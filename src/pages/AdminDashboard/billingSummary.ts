export type StorageFileDetail = {
  file_id: string;
  size_bytes: number;
  created_at: string;
  deleted_at?: string;
  cost: number;
};


export type BillingSessionData = {
  cost?: number;
  files?: number;
  file_details?: StorageFileDetail[];
};


export type BillingSummary = {
  user_id: number | string;
  breakdown?: Record<string, number>;
  usage?: Record<string, number>;
  storage_by_session?: Record<string, BillingSessionData>;
};

type SessionNode = {
  id: string;
  cost: number;
  file_count?: number;
  jobs: unknown[];
  file_details?: StorageFileDetail[]; 
};

type ComponentNode = {
  cost: number;
  sessions?: Record<string, SessionNode>;
  server_vm?: number;
  database_vm?: number;
  redis_vm?: number;
  artifact_registry?: number;
  vector_tile?: number;
  raster_tile?: number;
// COST
vector_tile_cost?: number;
raster_tile_cost?: number;
vector_tile_gateway_cost?: number;
raster_tile_gateway_cost?: number;

// USAGE
vector_tile_count?: number;
raster_tile_count?: number;
vector_tile_gateway_count?: number;
raster_tile_gateway_count?: number;
  tile_count?: number;
  worker_pool_light?:number;
  worker_pool_heavy?:number;
  worker_pool_beat?:number;
  api?: number;
  web?: number;
  flower?: number;  
};

type UserNode = {
  id: number | string;
  cost: number;
  components: Record<string, ComponentNode>;
};

export function applyBillingSummaryToUser(user: UserNode, summary: BillingSummary) {
  const mapboxCost = summary.breakdown?.MAPBOX_TILE || 0;
  const mapboxTiles = summary.usage?.MAPBOX_TILE || 0;
  const vectorCost = summary.breakdown?.VECTOR_TILE || 0;
  const rasterCost = summary.breakdown?.RASTER_TILE || 0;
  const vectorGatewayCost = summary.breakdown?.VECTOR_TILE_GATEWAY || 0;
  const rasterGatewayCost = summary.breakdown?.RASTER_TILE_GATEWAY || 0;
  const cloudRunAPI = summary.breakdown?.CLOUD_RUN_API || 0;
  const cloudRunWeb = summary.breakdown?.CLOUD_RUN_WEB || 0;
  const cloudRunFlower = summary.breakdown?.CLOUD_RUN_FLOWER || 0;
  const redisCost = summary.breakdown?.INFRA_REDIS || 0;
  const bucketCost = summary.breakdown?.GCS_STORAGE_GB_MONTH || 0;
  const storageBySession = summary.storage_by_session || {};
  const infraTotal = summary.breakdown?.INFRA_TOTAL || 0;
  const vmCost = summary.breakdown?.INFRA_VM || 0;
  const dbCost = summary.breakdown?.INFRA_CLOUDSQL || 0;
  const artifactRegistryCost =
  summary.breakdown?.INFRA_ARTIFACT_REGISTRY ||
  summary.breakdown?.INFRA_artifact_registry_repository ||
  0;
  const cloudRunTotal =
  vectorCost +
  rasterCost +
  vectorGatewayCost +
  rasterGatewayCost +
  cloudRunAPI +
  cloudRunWeb +
  cloudRunFlower ;

const workerLight = summary.breakdown?.INFRA_WORKER_POOL_LIGHT || 0;
const workerHeavy = summary.breakdown?.INFRA_WORKER_POOL_HEAVY || 0;
const workerBeat = summary.breakdown?.INFRA_WORKER_POOL_BEAT || 0;
const vectorTiles = summary.usage?.VECTOR_TILE || 0;
const rasterTiles = summary.usage?.RASTER_TILE || 0;
const vectorGatewayTiles = summary.usage?.VECTOR_TILE_GATEWAY || 0;
const rasterGatewayTiles = summary.usage?.RASTER_TILE_GATEWAY || 0;
user.components.infrastructure.worker_pool_light =
  (user.components.infrastructure.worker_pool_light || 0) + workerLight;

user.components.infrastructure.worker_pool_heavy =
  (user.components.infrastructure.worker_pool_heavy || 0) + workerHeavy;

user.components.infrastructure.worker_pool_beat =
  (user.components.infrastructure.worker_pool_beat || 0) + workerBeat;
  user.components.mapbox.cost += mapboxCost;
  user.components.mapbox.tile_count = (user.components.mapbox.tile_count || 0) + mapboxTiles;

user.components.cloud_run.vector_tile =
  (user.components.cloud_run.vector_tile || 0) + vectorCost;

user.components.cloud_run.raster_tile =
  (user.components.cloud_run.raster_tile || 0) + rasterCost;

  // COSTS
user.components.cloud_run.vector_tile_cost =
  (user.components.cloud_run.vector_tile_cost || 0) + vectorCost;

user.components.cloud_run.raster_tile_cost =
  (user.components.cloud_run.raster_tile_cost || 0) + rasterCost;

user.components.cloud_run.vector_tile_gateway_cost =
  (user.components.cloud_run.vector_tile_gateway_cost || 0) + vectorGatewayCost;

user.components.cloud_run.raster_tile_gateway_cost =
  (user.components.cloud_run.raster_tile_gateway_cost || 0) + rasterGatewayCost;


// USAGE
user.components.cloud_run.vector_tile_count =
  (user.components.cloud_run.vector_tile_count || 0) + vectorTiles;

user.components.cloud_run.raster_tile_count =
  (user.components.cloud_run.raster_tile_count || 0) + rasterTiles;

user.components.cloud_run.vector_tile_gateway_count =
  (user.components.cloud_run.vector_tile_gateway_count || 0) + vectorGatewayTiles;

user.components.cloud_run.raster_tile_gateway_count =
  (user.components.cloud_run.raster_tile_gateway_count || 0) + rasterGatewayTiles;
user.components.cloud_run.api =
  (user.components.cloud_run.api || 0) + cloudRunAPI;

user.components.cloud_run.web =
  (user.components.cloud_run.web || 0) + cloudRunWeb;

user.components.cloud_run.flower =
  (user.components.cloud_run.flower || 0) + cloudRunFlower;


user.components.cloud_run.cost += cloudRunTotal;
  user.components.bucket.cost += bucketCost;

  Object.entries(storageBySession).forEach(([sessionId, storageData]) => {
    const bucketComp = user.components.bucket;
    if (!bucketComp.sessions![sessionId]) {
      bucketComp.sessions![sessionId] = {
        id: sessionId,
        cost: 0,
        file_count: 0,
        jobs: [],
        file_details: [],
      };
    }
    bucketComp.sessions![sessionId].cost += storageData.cost || 0;
    bucketComp.sessions![sessionId].file_count = storageData.files || 0;
    bucketComp.sessions![sessionId].file_details = storageData.file_details || [];
  });

  user.components.infrastructure.redis_vm = (user.components.infrastructure.redis_vm || 0) + redisCost;
  const infraExtra = workerLight + workerHeavy + workerBeat;
  user.components.infrastructure.cost = infraTotal 
  user.components.infrastructure.server_vm = (user.components.infrastructure.server_vm || 0) + vmCost;
  user.components.infrastructure.database_vm = (user.components.infrastructure.database_vm || 0) + dbCost;

  user.cost += mapboxCost + bucketCost + cloudRunTotal + infraTotal;
  user.components.infrastructure.artifact_registry =
  (user.components.infrastructure.artifact_registry || 0) + artifactRegistryCost;
  return {
    mapboxCost,
    bucketCost,

    cloudRunTotal,
    vectorCost,
    rasterCost,
    vectorGatewayCost,
    rasterGatewayCost,
    cloudRunAPI,
    cloudRunWeb,
    cloudRunFlower,
    artifactRegistryCost,
    infraTotal,
    redisCost,
    workerLight,
    workerHeavy,
    workerBeat,
  };
}
