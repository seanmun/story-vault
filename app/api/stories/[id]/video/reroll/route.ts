import { requestFilm } from "../request";
export function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return requestFilm(request, context, true);
}
