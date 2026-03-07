variable "bucket_name" {
  description = "Name of the S3 bucket"
  type        = string
}

variable "enable_versioning" {
  description = "Enable versioning to protect against accidental overwrites/deletes"
  type        = bool
  default     = true
}

variable "transition_to_ia_days" {
  description = "Days before transitioning objects to STANDARD_IA for lower storage cost"
  type        = number
  default     = 30
}

variable "expiration_days" {
  description = "Days before expiring objects to control long-term storage costs"
  type        = number
  default     = 180
}

variable "common_tags" {
  description = "Tags applied to the S3 bucket"
  type        = map(string)
  default = {
    Name        = "ai_project_tracker-assets"
    Environment = "prod"
    Project     = "ai_project_tracker"
    ManagedBy   = "terraform"
  }
}

variable "allowed_origins" {
  description = "Origins allowed for CORS (browser uploads/downloads)"
  type        = list(string)
  default     = ["*"]
}
