# Puts the pictures the website uses next to it. Vercel runs this before publishing site/.
set -e
mkdir -p site/images
cp docs/images/applications-*.png docs/images/panel-*.png docs/images/signature-*.png docs/images/profile-*.png src/icons/128.png site/images/
