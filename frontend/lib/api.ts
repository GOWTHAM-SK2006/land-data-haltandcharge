import type {
  SiteVisitDetail,
  SiteVisitFormErrors,
  SiteVisitListResponse,
  SiteVisitSummary,
  SubmitSiteVisitPayload,
  SubmitSiteVisitResponse,
  UploadPhotosResponse,
} from './types';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || '/api').replace(
  /\/+$/,
  ''
);

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly fieldErrors?: SiteVisitFormErrors;

  constructor(
    statusCode: number,
    message: string,
    fieldErrors?: SiteVisitFormErrors
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.fieldErrors = fieldErrors;
  }
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  try {
    const data = (await res.json()) as {
      error?: string;
      fieldErrors?: SiteVisitFormErrors;
    };
    return new ApiError(
      res.status,
      data.error || 'Request failed. Please try again.',
      data.fieldErrors
    );
  } catch {
    return new ApiError(
      res.status,
      res.status >= 500
        ? 'The server encountered an error. Please try again shortly.'
        : 'Request failed. Please review your entries and try again.'
    );
  }
}

export async function uploadSitePhotos(
  files: File[],
  submissionId: string
): Promise<UploadPhotosResponse> {
  const formData = new FormData();
  formData.append('submissionId', submissionId);
  for (const file of files) {
    formData.append('photos', file, file.name);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/site-visits/upload-photos`, {
      method: 'POST',
      body: formData,
    });
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the server to upload photographs. Check your internet connection and try again.'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const data = (await response.json()) as UploadPhotosResponse;
  if (!Array.isArray(data.paths) || data.paths.length !== files.length) {
    throw new ApiError(
      502,
      'Unexpected upload response from the server. Please try again.'
    );
  }

  return data;
}

export async function submitSiteVisit(
  payload: SubmitSiteVisitPayload
): Promise<SubmitSiteVisitResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/site-visits`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the server. Check your internet connection and try again.'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const data = (await response.json()) as SubmitSiteVisitResponse;
  if (!data?.id) {
    throw new ApiError(
      502,
      'Submission could not be confirmed by the server. Please try again.'
    );
  }

  return data;
}

export async function getSiteVisitSummary(
  today: string
): Promise<SiteVisitSummary> {
  let response: Response;
  try {
    const params = new URLSearchParams({ today });
    response = await fetch(`${API_BASE_URL}/site-visits/summary?${params}`, {
      method: 'GET',
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the server to load dashboard statistics.'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as SiteVisitSummary;
}

export async function listSiteVisits(options: {
  limit?: number;
  offset?: number;
} = {}): Promise<SiteVisitListResponse> {
  const params = new URLSearchParams();
  if (options.limit !== undefined) {
    params.set('limit', String(options.limit));
  }
  if (options.offset !== undefined) {
    params.set('offset', String(options.offset));
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/site-visits?${params}`, {
      method: 'GET',
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the server to load site visits.'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as SiteVisitListResponse;
}

export async function getSiteVisitById(id: string): Promise<SiteVisitDetail> {
  let response: Response;
  try {
    response = await fetch(
      `${API_BASE_URL}/site-visits/${encodeURIComponent(id)}`,
      {
        method: 'GET',
        cache: 'no-store',
      }
    );
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the server to load site visit details.'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as SiteVisitDetail;
}
