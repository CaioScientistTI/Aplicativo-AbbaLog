from rest_framework.decorators import api_view
from rest_framework.response import Response


@api_view(['GET'])
def health(request):
    """Verificacao de saude da API (Fase 1: sem regra de negocio)."""
    return Response({'status': 'ok', 'service': 'abba-log-api', 'version': 'v1'})
