import { api } from "@/lib/api";
import type { PagedResult } from "@/lib/types";
import type { Option } from "@/components/common/EntityManager";

/** Loads `{id,name}`-like lists for select options. */
export const loadOptions = async <T,>(path: string, map: (x: T) => Option): Promise<Option[]> =>
  (await api.get<PagedResult<T>>(path)).items.map(map);
