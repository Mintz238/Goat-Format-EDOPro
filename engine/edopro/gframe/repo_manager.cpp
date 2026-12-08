// Copyright (c) 2019-2020 Edoardo Lolletti <edoardo762@gmail.com>
// Copyright (c) 2020 Dylam De La Torre <dyxel04@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
// Refer to the COPYING file included.

#include "repo_manager.h"
#include "utils.h"
#include "fmt.h"

namespace ygo {

bool GitRepo::Sanitize() {
	if(!not_git_repo && url.empty())
		return false;

	if(repo_path.size())
		repo_path = epro::format("./{}", repo_path);

	if(repo_name.empty() && repo_path.empty()) {
		if(url.empty())
			return false;
		repo_name = Utils::GetFileName(url);
		if(repo_name.empty())
			return false;
		repo_path = epro::format("./repositories/{}", repo_name);
	} else if(repo_name.empty())
		repo_name = Utils::GetFileName(repo_path);
	else if(repo_path.empty())
		repo_path = epro::format("./repositories/{}", repo_name);

	data_path = Utils::NormalizePath(epro::format("{}/{}/", repo_path, data_path));

	if(lflist_path.size())
		lflist_path = Utils::NormalizePath(epro::format("{}/{}/", repo_path, lflist_path));
	else
		lflist_path = Utils::NormalizePath(epro::format("{}/lflists/", repo_path));

	if(script_path.size())
		script_path = Utils::NormalizePath(epro::format("{}/{}/", repo_path, script_path));
	else
		script_path = Utils::NormalizePath(epro::format("{}/script/", repo_path));

	if(pics_path.size())
		pics_path = Utils::NormalizePath(epro::format("{}/{}/", repo_path, pics_path));
	else
		pics_path = Utils::NormalizePath(epro::format("{}/pics/", repo_path));

	if(has_core || core_path.size()) {
		has_core = true;
		core_path = Utils::NormalizePath(epro::format("{}/{}/", repo_path, core_path));
	}
	return true;
}

RepoManager::RepoManager() {
	read_only = true;
}

RepoManager::~RepoManager() {
	TerminateThreads();
}

size_t RepoManager::GetUpdatingReposNumber() const {
	return 0;
}

std::vector<const GitRepo*> RepoManager::GetAllRepos() const {
	return {};
}

std::vector<const GitRepo*> RepoManager::GetReadyRepos() {
	return {};
}

std::map<std::string, int> RepoManager::GetRepoStatus() {
	return {};
}

void RepoManager::LoadRepositoriesFromJson(const nlohmann::json&) {
}

bool RepoManager::TerminateIfNothingLoaded() {
	return true;
}

void RepoManager::TerminateThreads() {
}

void RepoManager::AddRepo(GitRepo&&) {
}

void RepoManager::SetRepoPercentage(const std::string&, int) {
}

void RepoManager::CloneOrUpdateTask() {
}

}
