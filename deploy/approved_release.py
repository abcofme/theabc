"""Select images from a root-owned approval marker; ordinary pushes keep normal builds."""
import json
from pathlib import Path
import re
import subprocess
import sys

MARKER = Path('/opt/karkas/codex-sites/2a6b2121-0a5e-461b-b2cd-ede69102c2e3/approved-release.json')


def approved_images(target, record):
    if not isinstance(record, dict) or record.get('revision') != target:
        return None
    if not re.fullmatch(r'[a-f0-9]{40,64}', target):
        raise ValueError('Invalid approved commit')
    if set(record) != {'revision', 'backendImage', 'webImage'}:
        raise ValueError('Invalid approval marker')
    images = [record['backendImage'], record['webImage']]
    if not all(isinstance(image, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', image) for image in images):
        raise ValueError('Approval must identify immutable images')
    return images


def select_images(target, marker=MARKER, command=subprocess.check_output):
    if not marker.exists():
        return '--build'
    info = marker.lstat()
    if marker.is_symlink() or info.st_uid != 0 or info.st_mode & 0o077:
        raise ValueError('Approval marker must belong to root and be private')
    images = approved_images(target, json.loads(marker.read_text()))
    if images is None:
        return '--build'
    # Validate both images before changing either production tag.
    for image in images:
        value = json.loads(command(['docker', 'image', 'inspect', image]))
        if value[0]['Id'] != image:
            raise ValueError('Approved image is missing')
    for image, name in zip(images, ('theabc-backend', 'theabc-web'), strict=True):
        command(['docker', 'tag', image, name])
    return '--no-build'


if __name__ == '__main__':
    print(select_images(sys.argv[1]))
