from rest_framework import status, permissions
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.views import exception_handler
from rest_framework.exceptions import APIException, ValidationError, AuthenticationFailed, NotAuthenticated, PermissionDenied, NotFound
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from apps.users.models import User
from apps.users.serializers import UserSerializer, RegisterSerializer, LoginSerializer

class AppException(APIException):
    status_code = status.HTTP_422_UNPROCESSABLE_ENTITY
    default_code = 'VALIDATION_ERROR'
    default_detail = 'An error occurred.'

    def __init__(self, detail=None, code=None, status_code=None, details=None):
        if status_code is not None:
            self.status_code = status_code
        if code is not None:
            self.default_code = code
        self.details = details or {}
        super().__init__(detail or self.default_detail, code=self.default_code)

def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)

    code = "INTERNAL_SERVER_ERROR"
    message = str(exc)
    details = {}

    if isinstance(exc, AppException):
        code = exc.default_code
        message = str(exc.detail) if hasattr(exc, 'detail') else str(exc)
        details = exc.details
    elif isinstance(exc, ValidationError):
        code = "VALIDATION_ERROR"
        message = "Validation failed for one or more fields."
        details = exc.detail
    elif isinstance(exc, (AuthenticationFailed, NotAuthenticated)):
        code = "UNAUTHENTICATED"
        message = "Authentication credentials were not provided or are invalid."
    elif isinstance(exc, PermissionDenied):
        code = "FORBIDDEN"
        message = "You do not have permission to perform this action."
    elif isinstance(exc, NotFound):
        code = "NOT_FOUND"
        message = str(exc.detail) if hasattr(exc, 'detail') else "Resource not found."
    elif isinstance(exc, (InvalidToken, TokenError)):
        code = "UNAUTHENTICATED"
        message = "Token is invalid or expired."

    if response is not None:
        response.data = {
            "error": {
                "code": code,
                "message": message,
                "details": details or (response.data if isinstance(response.data, dict) and "error" not in response.data else {})
            }
        }
    else:
        response = Response(
            {
                "error": {
                    "code": code,
                    "message": message,
                    "details": details
                }
            },
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

    return response

# Permissions
class IsAdminRole(permissions.BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and (request.user.role == User.Role.ADMIN or request.user.is_staff or request.user.is_superuser))

class IsAgentRole(permissions.BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == User.Role.AGENT)

class IsCustomerRole(permissions.BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == User.Role.CUSTOMER)

class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        if not serializer.is_valid():
            raise AppException(detail="Validation error", code="VALIDATION_ERROR", status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, details=serializer.errors)
        user = serializer.save()
        return Response({
            "user": UserSerializer(user).data
        }, status=status.HTTP_201_CREATED)

class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        if not serializer.is_valid():
            raise AppException(detail="Invalid credentials", code="UNAUTHENTICATED", status_code=status.HTTP_401_UNAUTHORIZED, details=serializer.errors)
        user = serializer.validated_data['user']
        refresh = RefreshToken.for_user(user)
        access_token = str(refresh.access_token)
        refresh_token = str(refresh)

        response = Response({
            "accessToken": access_token,
            "refreshToken": refresh_token,
            "user": UserSerializer(user).data
        }, status=status.HTTP_200_OK)

        response.set_cookie(
            key='refreshToken',
            value=refresh_token,
            httponly=True,
            samesite='Lax',
            secure=False # set to True in HTTPS production
        )
        return response

class RefreshView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        refresh_token = request.data.get('refreshToken') or request.COOKIES.get('refreshToken')
        if not refresh_token:
            raise AppException(detail="Refresh token required", code="UNAUTHENTICATED", status_code=status.HTTP_401_UNAUTHORIZED)
        try:
            refresh = RefreshToken(refresh_token)
            access_token = str(refresh.access_token)
            return Response({"accessToken": access_token}, status=status.HTTP_200_OK)
        except Exception:
            raise AppException(detail="Invalid or expired refresh token", code="UNAUTHENTICATED", status_code=status.HTTP_401_UNAUTHORIZED)

class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        response = Response(status=status.HTTP_204_NO_CONTENT)
        response.delete_cookie('refreshToken')
        return response

class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response({"user": UserSerializer(request.user).data}, status=status.HTTP_200_OK)
