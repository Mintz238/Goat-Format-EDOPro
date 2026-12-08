#include "image_downloader.h"

namespace ygo {

static const epro::path_string empty_path;

ImageDownloader::ImageDownloader() : stop_threads(true) {
}

ImageDownloader::~ImageDownloader() {
}

void ImageDownloader::AddDownloadResource(PicSource) {
}

void ImageDownloader::DownloadPic() {
}

ImageDownloader::downloadStatus ImageDownloader::GetDownloadStatus(uint32_t, imgType) {
	return downloadStatus::NONE;
}

epro::path_stringview ImageDownloader::GetDownloadPath(uint32_t, imgType) {
	return empty_path;
}

void ImageDownloader::AddToDownloadQueue(uint32_t, imgType) {
}

}
