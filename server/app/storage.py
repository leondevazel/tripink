from uuid import uuid4

import boto3
from botocore.config import Config

from app.config import settings

UPLOAD_SECONDS = 15 * 60
VIEW_SECONDS = 60 * 60

s3 = boto3.client(
    "s3",
    endpoint_url=settings.s3_endpoint,
    region_name=settings.s3_region,
    aws_access_key_id=settings.s3_key_id,
    aws_secret_access_key=settings.s3_secret,
    config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
)


def folder_of(trip_id: int):
    return f"trips/{trip_id}/"


# 목록과 공유 페이지에 쓰는 작은 사진. 큰 사진 옆에 같이 둔다
def small_key(key: str):
    return key.removesuffix(".jpg") + "-s.jpg"


def new_key(trip_id: int):
    return f"{folder_of(trip_id)}{uuid4().hex}.jpg"


def upload_url(key: str, size: int):
    # 크기까지 서명해 두면 약속한 것보다 큰 파일은 저장소가 거절한다
    params = {
        "Bucket": settings.s3_bucket,
        "Key": key,
        "ContentType": "image/jpeg",
        "ContentLength": size,
    }
    return s3.generate_presigned_url("put_object", params, UPLOAD_SECONDS)


def view_url(key: str):
    params = {"Bucket": settings.s3_bucket, "Key": key}
    return s3.generate_presigned_url("get_object", params, VIEW_SECONDS)


def read(key: str) -> bytes:
    return s3.get_object(Bucket=settings.s3_bucket, Key=key)["Body"].read()


def files(prefix: str):
    pages = s3.get_paginator("list_objects_v2").paginate(Bucket=settings.s3_bucket, Prefix=prefix)
    for page in pages:
        yield from page.get("Contents", [])


def delete(keys: list[str]):
    # 저장소는 한 번에 1000개까지만 지운다
    for i in range(0, len(keys), 1000):
        objects = [{"Key": key} for key in keys[i : i + 1000]]
        result = s3.delete_objects(Bucket=settings.s3_bucket, Delete={"Objects": objects, "Quiet": True})
        if result.get("Errors"):
            raise RuntimeError(f"사진 {len(result['Errors'])}장을 지우지 못했다")


def delete_folder(trip_id: int):
    # 올리다 만 사진은 DB에 없어서, 폴더에 있는 파일을 모두 찾아 지운다
    delete([item["Key"] for item in files(folder_of(trip_id))])
