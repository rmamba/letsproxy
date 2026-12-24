pipeline {
    agent any

    environment {
        gitLabel = VersionNumber([
            projectStartDate: '2023-01-01',
            versionNumberString: "${params.gitLabel}",
            worstResultForIncrement: 'SUCCESS'
        ])
    }

    stages {
        stage('Unit Test') {
            steps {
                script {
                    currentBuild.displayName = "${params.gitLabel}"
                }
                echo 'Skipped...'
            }
        }
        stage('Docker Build') {
            steps {
                sh 'chmod +x docker-login.sh'
                sh './docker-login.sh'
                sh "docker build --build-arg debug_mode=--no-dev -t rmamba/letsproxy:latest ."
            }
        }
        stage('E2E Test (local)') {
            steps {
                echo 'Skipped...'
            }
        }
        stage('Docker:latest') {
            steps {
                sh "docker push rmamba/letsproxy:latest"
            }
        }
        stage('Push to stage') {
            steps {
                echo 'Skipped...'
                // sh './redeploy-rancher-stage.sh'
            }
        }
        stage('E2E Test (stage)') {
            steps {
                echo 'Skipped...'
            }
        }
        stage('Docker:tag') {
            steps {
                sh "docker tag rocinante/letsproxy:latest rmamba/letsproxy:${params.gitLabel}"
                sh "docker push rmamba/letsproxy:${params.gitLabel}"
                sh "docker rmi rmamba/letsproxy:${params.gitLabel}"
                sh "docker rmi rmamba/letsproxy:latest"
            }
        }
        stage('Push to production') {
            steps {
                echo 'Skipped...'
                // sh "chmod +x redeploy.sh"
                // sh "./redeploy.sh"
            }
        }
        stage('E2E Test (production)') {
            steps {
                echo 'Skipped...'
            }
        }
    }
}
