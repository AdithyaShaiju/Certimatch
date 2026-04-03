from django.conf import settings
from django.http import HttpResponsePermanentRedirect


class CanonicalLocalhostMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if settings.DEBUG:
            host = request.get_host()
            if host.startswith('127.0.0.1'):
                redirect_host = host.replace('127.0.0.1', 'localhost', 1)
                target = f"{request.scheme}://{redirect_host}{request.get_full_path()}"
                return HttpResponsePermanentRedirect(target)

        return self.get_response(request)
