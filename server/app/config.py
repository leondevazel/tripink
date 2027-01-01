from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    jwt_secret: str = Field(min_length=32)

    kakao_client_id: str
    kakao_client_secret: str
    kakao_redirect_uri: str
    # 계정을 지울 때 카카오와의 연결도 끊는 데 쓴다. 비어 있으면 우리 쪽만 지운다
    kakao_admin_key: str = ""

    s3_endpoint: str
    s3_region: str
    s3_bucket: str
    s3_key_id: str
    s3_secret: str

    # 공유 페이지의 나도 만들기 단추가 여는 주소. 비어 있으면 단추가 숨는다
    install_url: str = ""

    # 개인정보 처리방침과 이용약관에 나오는 운영자. 비어 있으면 초안이라고 나온다
    operator: str = ""
    contact: str = ""


settings = Settings()
